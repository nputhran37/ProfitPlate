import sys
import os
from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import streamlit as st

import shap

MODEL_DIR = Path(__file__).resolve().parent / "newModels"

@st.cache_resource
def load_model_assets():
    model_path = MODEL_DIR / "zomato_rf_model.pkl"
    columns_path = MODEL_DIR / "model_columns.pkl"
    market_context_path = MODEL_DIR / "market_context.pkl"

    if not market_context_path.exists():
        market_context_path = Path(__file__).resolve().parent / "market_context.pkl"

    model = joblib.load(model_path)
    columns = joblib.load(columns_path)
    le_city = joblib.load(MODEL_DIR / "le_city.pkl")
    le_location = joblib.load(MODEL_DIR / "le_location.pkl")
    le_cuisine = joblib.load(MODEL_DIR / "le_cuisine.pkl")
    le_rest = joblib.load(MODEL_DIR / "le_rest.pkl")
    market_context = joblib.load(market_context_path) if market_context_path.exists() else {}
    return model, columns, le_city, le_location, le_cuisine, le_rest, market_context

final_rf_model, model_feature_columns, le_city, le_location, le_cuisine, le_rest, market_context = load_model_assets()

@st.cache_resource
def get_shap_explainer(_model):
    try:
        return shap.TreeExplainer(_model)
    except Exception as e:
        st.write("Could not load SHAP explainer:", e)
        return None

explainer = get_shap_explainer(final_rf_model)

def encode_label(encoder, value):
    val_str = str(value).strip()
    if hasattr(encoder, "classes_") and val_str in encoder.classes_:
        return int(encoder.transform([val_str])[0])
    return 0

def split_count(text):
    if not text:
        return 1
    return len([item.strip() for item in str(text).split(',') if item.strip()])

st.set_page_config(page_title="ProfitPlate - Multi-City Predictor", layout="wide")
st.title('🍽️ ProfitPlate - Multi-City Pre-Launch Restaurant Predictor')
st.markdown("Zero-target-leakage pre-launch feasibility analysis for **Tier-1 Indian Metros** (Mumbai, Bangalore, Delhi NCR, Hyderabad, Chennai, Pune).")

# Load city locations hierarchy
dataset_path = Path(__file__).resolve().parent / "Datasets" / "unified_restaurants.csv"
city_locations = {}
if dataset_path.exists():
    df_uni = pd.read_csv(dataset_path)
    for city_name, group in df_uni.groupby('city'):
        city_locations[city_name] = sorted(group['location'].dropna().unique().tolist())
else:
    for city_name in le_city.classes_:
        city_locations[city_name] = sorted(le_location.classes_.tolist())

st.sidebar.header('1. City & Location Setup')

with st.sidebar:
    selected_city = st.selectbox('Target City', sorted(list(le_city.classes_)), index=0)
    avail_locations = city_locations.get(selected_city, sorted(list(le_location.classes_)))
    selected_location = st.selectbox(f'Neighborhood Location ({selected_city})', avail_locations)

    st.sidebar.header('2. Concept & Operational Setup')
    selected_primary_cuisine = st.selectbox('Primary Cuisine', sorted(list(le_cuisine.classes_)))
    selected_rest_type = st.selectbox('Restaurant Type', sorted(list(le_rest.classes_)))
    cost_for_two = st.slider('Approximate Cost for Two (₹)', 100, 5000, 600, step=50)

    online_order_str = st.radio('Online Ordering Available?', ('Yes', 'No'))
    book_table_str = st.radio('Table Booking Available?', ('Yes', 'No'))
    is_pure_veg_str = st.radio('Pure Vegetarian Option?', ('No', 'Yes'))

if st.sidebar.button('🚀 Predict Pre-Launch Success', type="primary"):
    cost_clean = max(cost_for_two, 1.0)
    cost_log = float(np.log1p(cost_clean))

    oo_str = str(online_order_str).strip().lower()
    online_order_yes = 1 if oo_str in ['yes', '1', 'true'] else 0
    online_order_known = 1

    bt_str = str(book_table_str).strip().lower()
    book_table_yes = 1 if bt_str in ['yes', '1', 'true'] else 0
    book_table_known = 1

    is_pure_veg = 1 if is_pure_veg_str == 'Yes' else 0

    global_mean = market_context.get('global_mean', 0.4779)
    city_means = market_context.get('city_means', {})
    city_prior = city_means.get(selected_city, global_mean)

    loc_lookup = market_context.get('location_lookup', {})
    cuisine_lookup = market_context.get('cuisine_lookup', {})
    comp_lookup = market_context.get('competition_lookup', {})

    loc_success = float(loc_lookup.get((selected_city, selected_location), city_prior))
    c_success = float(cuisine_lookup.get((selected_city, selected_primary_cuisine), city_prior))

    if cost_clean < 300:
        pb = 0
    elif cost_clean < 500:
        pb = 1
    elif cost_clean < 800:
        pb = 2
    elif cost_clean < 1200:
        pb = 3
    else:
        pb = 4

    pb_comp = float(comp_lookup.get((selected_city, selected_location, pb), 0))

    data = {
        'city_enc': encode_label(le_city, selected_city),
        'location_enc': encode_label(le_location, selected_location),
        'primary_cuisine_enc': encode_label(le_cuisine, selected_primary_cuisine),
        'rest_type_enc': encode_label(le_rest, selected_rest_type),
        'cost_log': cost_log,
        'num_cuisines': 1,
        'book_table_yes': book_table_yes,
        'book_table_known': book_table_known,
        'online_order_yes': online_order_yes,
        'online_order_known': online_order_known,
        'is_pure_veg': is_pure_veg,
        'location_avg_success_rate': loc_success,
        'cuisine_avg_success_rate': c_success,
        'price_bracket_competition': pb_comp
    }

    input_df = pd.DataFrame([data])[model_feature_columns]
    probability = float(final_rf_model.predict_proba(input_df)[:, 1][0])
    is_promising = probability >= 0.40

    st.subheader(f'Prediction Report for Concept in {selected_location}, {selected_city}:')
    
    col1, col2 = st.columns(2)
    with col1:
        st.metric(label="Predicted Success Probability", value=f"{probability:.1%}")
    with col2:
        if is_promising:
            st.success("✓ HIGH PROBABILITY PRE-LAUNCH CONCEPT")
        else:
            st.warning("⚠ HIGH RISK / CHALLENGING MARKET FIT")

    st.markdown("---")
    st.subheader("📊 Market Context Benchmarks")
    mcol1, mcol2, mcol3 = st.columns(3)
    mcol1.metric("Neighborhood Baseline", f"{loc_success:.1%}")
    mcol2.metric("Cuisine Baseline", f"{c_success:.1%}")
    mcol3.metric("Price Competition", f"{int(pb_comp)} restaurants")

    if explainer is not None:
        st.markdown("---")
        st.subheader("💡 Model Attribution Drivers (SHAP Explainability)")
        try:
            shap_values = explainer.shap_values(input_df)
            if isinstance(shap_values, list):
                s_vals = shap_values[1][0]
            elif len(np.array(shap_values).shape) == 3:
                s_vals = shap_values[0, :, 1]
            else:
                s_vals = shap_values[0]

            shap_df = pd.DataFrame({
                'Feature': model_feature_columns,
                'SHAP Impact': s_vals
            }).sort_values(by='SHAP Impact', ascending=False)
            
            st.dataframe(shap_df.style.format({'SHAP Impact': '{:+.4f}'}), use_container_width=True)
        except Exception as e:
            st.write("Error computing SHAP values:", e)