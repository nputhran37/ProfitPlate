# !pip install streamlit pandas scikit-learn joblib

from pathlib import Path

import joblib
import numpy as np
import pandas as pd
import streamlit as st

MODEL_DIR = Path(__file__).resolve().parent / "newModels"


# Load the trained model, feature columns, and label encoders.
@st.cache_resource
@st.cache_resource
def load_model_assets():
    model_path = MODEL_DIR / "zomato_rf_model.pkl"
    if not model_path.exists():
        model_path = MODEL_DIR / "zomato_rf_model (1).pkl"

    columns_path = MODEL_DIR / "model_columns.pkl"
    if not columns_path.exists():
        columns_path = MODEL_DIR / "model_columns (1).pkl"

    market_context_path = MODEL_DIR / "market_context.pkl"
    if not market_context_path.exists():
        market_context_path = Path(__file__).resolve().parent / "market_context.pkl"

    model = joblib.load(model_path)
    columns = joblib.load(columns_path)
    le_location = joblib.load(MODEL_DIR / "le_location.pkl")
    le_cuisine = joblib.load(MODEL_DIR / "le_cuisine.pkl")
    le_rest = joblib.load(MODEL_DIR / "le_rest.pkl")
    market_context = joblib.load(market_context_path) if market_context_path.exists() else {}
    return model, columns, le_location, le_cuisine, le_rest, market_context


final_rf_model, model_feature_columns, le_location, le_cuisine, le_rest, market_context = load_model_assets()


def encode_label(encoder, value):
    value = str(value)
    if hasattr(encoder, "classes_") and value in encoder.classes_:
        return int(encoder.transform([value])[0])
    return 0


def split_count(text):
    if not text:
        return 0
    return len([item.strip() for item in text.split(',') if item.strip()])

def predict_restaurant_success(
    online_order_str, book_table_str, votes, cost_for_two, 
    location_str, cuisines_str, dish_liked_str, rest_type_str, primary_cuisine_str,
    model, feature_columns
):
    online_order = 1 if online_order_str.lower() == 'yes' else 0
    book_table = 1 if book_table_str.lower() == 'yes' else 0
    cost_log = np.log1p(max(cost_for_two, 0))
    num_cuisines = split_count(cuisines_str)

    loc = str(location_str).strip()
    primary_c = str(primary_cuisine_str).strip() if primary_cuisine_str else (cuisines_str.split(',')[0].strip() if cuisines_str else 'Unknown')
    cost = max(cost_for_two, 0)

    if cost <= 300:
        pb = 0
    elif cost <= 500:
        pb = 1
    elif cost <= 800:
        pb = 2
    elif cost <= 1200:
        pb = 3
    else:
        pb = 4

    loc_success = market_context.get('location_success_dict', {}).get(loc, market_context.get('global_success_mean', 0.5))
    c_success = market_context.get('cuisine_success_dict', {}).get(primary_c, market_context.get('global_success_mean', 0.5))
    loc_sentiment = market_context.get('location_sentiment_dict', {}).get(loc, market_context.get('global_sentiment_mean', 0.5))
    pb_comp = market_context.get('price_competition_dict', {}).get((loc, pb), 1)

    data = {
        'online_order': online_order,
        'book_table': book_table,
        'cost_log': cost_log,
        'num_cuisines': num_cuisines,
        'location_enc': encode_label(le_location, loc),
        'rest_type_enc': encode_label(le_rest, rest_type_str),
        'primary_cuisine_enc': encode_label(le_cuisine, primary_c),
        'location_avg_success_rate': loc_success,
        'cuisine_avg_success_rate': c_success,
        'location_avg_sentiment': loc_sentiment,
        'price_bracket_competition': pb_comp
    }

    # Initialize a DataFrame for prediction with all feature columns from training data, set to 0
    input_df = pd.DataFrame(0, index=[0], columns=feature_columns)

    # Populate the known features
    for key, value in data.items():
        if key in input_df.columns:
            input_df[key] = value

    success_probability = model.predict_proba(input_df)[:, 1][0]
    return success_probability

# Streamlit app layout
st.set_page_config(page_title="Restaurant Success Predictor", layout="wide")
st.title('🍽️ Restaurant Success Predictor')
st.markdown("Predict the probability of a restaurant being 'successful' (rate > 3.7) based on its characteristics.")

st.sidebar.header('Restaurant Characteristics')

# User input widgets
with st.sidebar:
    name = st.text_input('Restaurant Name', 'My Awesome Eatery')
    online_order = st.radio('Online Order Available?', ('Yes', 'No'))
    book_table = st.radio('Table Booking Available?', ('Yes', 'No'))
    votes = st.slider('Number of Votes', 0, 5000, 150)
    cost_for_two = st.slider('Approximate Cost for Two People', 100, 5000, 800)

    location = st.selectbox('Location', sorted([str(item) for item in le_location.classes_]))
    rest_type = st.selectbox('Restaurant Type', sorted([str(item) for item in le_rest.classes_]))
    primary_cuisine = st.selectbox('Primary Cuisine', sorted([str(item) for item in le_cuisine.classes_]))

    cuisines = st.text_input('Cuisines (comma-separated)', 'North Indian, Italian')
    dish_liked = st.text_input('Dish Liked (comma-separated)', 'Biryani, Pizza')


# Prediction button
if st.sidebar.button('Predict Success'):
    # Make prediction
    probability = predict_restaurant_success(
        online_order,
        book_table,
        votes,
        float(cost_for_two),
        location,
        cuisines,
        dish_liked,
        rest_type,
        primary_cuisine,
        final_rf_model,
        model_feature_columns
    )

    st.subheader(f'Prediction for {name}:')
    st.metric(label="Probability of Success", value=f"{probability:.2%}")

    if probability > 0.5:
        st.success(f"This restaurant has a high ({probability:.2%}) probability of being successful!")
    else:
        st.warning(f"This restaurant has a lower ({probability:.2%}) probability of being successful. Consider adjustments.")

    st.markdown("""
    --- 
    **How to interpret this:**
    A 'successful' restaurant is defined as one with a rating greater than 3.7.
    """)

else:
    st.info("Enter restaurant details in the sidebar and click 'Predict Success' to see the outcome.")