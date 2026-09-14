import sys
import os
user_site = r"C:\Users\HP\AppData\Local\Programs\Python\Python314\Lib\site-packages"
if os.path.exists(user_site) and user_site not in sys.path:
    sys.path.append(user_site)

import pandas as pd
import joblib
from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
import numpy as np
from typing import Optional

app = FastAPI()

MODEL_DIR = Path(__file__).resolve().parent / 'newModels'

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

def load_model_and_columns():
    model_path = MODEL_DIR / 'zomato_rf_model.pkl'
    if not model_path.exists():
        model_path = MODEL_DIR / 'zomato_rf_model (1).pkl'
        
    columns_path = MODEL_DIR / 'model_columns.pkl'
    if not columns_path.exists():
        columns_path = MODEL_DIR / 'model_columns (1).pkl'

    location_encoder_path = MODEL_DIR / 'le_location.pkl'
    cuisine_encoder_path = MODEL_DIR / 'le_cuisine.pkl'
    rest_encoder_path = MODEL_DIR / 'le_rest.pkl'
    market_context_path = MODEL_DIR / 'market_context.pkl'
    if not market_context_path.exists():
        market_context_path = Path(__file__).resolve().parent / 'market_context.pkl'
    
    if model_path.exists() and columns_path.exists() and location_encoder_path.exists() and cuisine_encoder_path.exists() and rest_encoder_path.exists():
        model = joblib.load(model_path)
        columns = joblib.load(columns_path)
        le_location = joblib.load(location_encoder_path)
        le_cuisine = joblib.load(cuisine_encoder_path)
        le_rest = joblib.load(rest_encoder_path)
        market_context = joblib.load(market_context_path) if market_context_path.exists() else {}
        return model, columns, le_location, le_cuisine, le_rest, market_context
    return None, None, None, None, None, {}

model, model_feature_columns, le_location, le_cuisine, le_rest, market_context = load_model_and_columns()

shap_explainer = None

def get_shap_explainer():
    global shap_explainer
    if shap_explainer is None and model is not None:
        try:
            import sys
            user_site = r"C:\Users\HP\AppData\Local\Programs\Python\Python314\Lib\site-packages"
            if user_site not in sys.path:
                sys.path.append(user_site)
            import shap
            shap_explainer = shap.TreeExplainer(model)
            print("SHAP TreeExplainer initialized successfully.")
        except Exception as e:
            print(f"Could not initialize SHAP explainer: {e}")
            shap_explainer = None
    return shap_explainer


def encode_label(encoder, value):
    if value is None:
        return 0
    value = str(value).strip()
    if value == '':
        return 0
    if hasattr(encoder, 'classes_') and value in encoder.classes_:
        return int(encoder.transform([value])[0])
    return 0


def split_count(text):
    if not text:
        return 0
    return len([item.strip() for item in text.split(',') if item.strip()])

class PredictionRequest(BaseModel):
    online_order: str
    book_table: str
    votes: Optional[int] = 0
    cost_for_two: float
    location: str
    rest_type: Optional[str] = ''
    primary_cuisine: Optional[str] = ''
    cuisines: str
    dish_liked: Optional[str] = ''

def compute_tree_contributions(rf_model, X_df):
    feature_contributions = np.zeros(X_df.shape[1])
    n_trees = len(rf_model.estimators_)
    X_mat = X_df.values
    for tree in rf_model.estimators_:
        t = tree.tree_
        node_indicator = tree.decision_path(X_mat)
        node_index = node_indicator.indices
        
        values = t.value[:, 0, :]
        probs = values[:, 1] / np.maximum(values.sum(axis=1), 1e-9)
        
        for i in range(len(node_index) - 1):
            curr_node = node_index[i]
            next_node = node_index[i+1]
            feat = t.feature[curr_node]
            if feat >= 0:
                diff = probs[next_node] - probs[curr_node]
                feature_contributions[feat] += diff / n_trees
    return feature_contributions

@app.post("/predict")
def predict(request: PredictionRequest):
    if model is None or model_feature_columns is None:
        return {"error": "Model files not found. Please train the model first."}
        
    online_order_val = 1 if request.online_order.lower() == 'yes' else 0
    book_table_val = 1 if request.book_table.lower() == 'yes' else 0
    cost_log = np.log1p(max(request.cost_for_two, 0))
    num_cuisines = split_count(request.cuisines)

    loc = str(request.location).strip()
    primary_c = str(request.primary_cuisine).strip() if request.primary_cuisine else (request.cuisines.split(',')[0].strip() if request.cuisines else 'Unknown')
    cost = max(request.cost_for_two, 0)
    
    # Determine price bracket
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
        'online_order': online_order_val,
        'book_table': book_table_val,
        'cost_log': cost_log,
        'num_cuisines': num_cuisines,
        'location_enc': encode_label(le_location, loc),
        'rest_type_enc': encode_label(le_rest, request.rest_type),
        'primary_cuisine_enc': encode_label(le_cuisine, primary_c),
        'location_avg_success_rate': loc_success,
        'cuisine_avg_success_rate': c_success,
        'location_avg_sentiment': loc_sentiment,
        'price_bracket_competition': pb_comp
    }

    input_df = pd.DataFrame(0, index=[0], columns=model_feature_columns)

    for key, value in data.items():
        if key in input_df.columns:
            input_df[key] = value

    success_probability = model.predict_proba(input_df)[:, 1][0]
    optimal_threshold = market_context.get('optimal_threshold', 0.40)
    is_promising = bool(success_probability >= optimal_threshold)

    shap_explanation = []
    base_val = 0.50
    feat_vals = None

    explainer = get_shap_explainer()
    if explainer is not None:
        try:
            raw_shap = explainer.shap_values(input_df)
            if hasattr(explainer, 'expected_value'):
                ev = explainer.expected_value
                if isinstance(ev, (list, np.ndarray)) and len(ev) > 1:
                    base_val = float(ev[1])
                elif isinstance(ev, (float, int, np.number)):
                    base_val = float(ev)

            if isinstance(raw_shap, list) and len(raw_shap) > 1:
                feat_vals = raw_shap[1][0]
            elif isinstance(raw_shap, np.ndarray):
                if len(raw_shap.shape) == 3:
                    feat_vals = raw_shap[0, :, 1]
                elif len(raw_shap.shape) == 2:
                    feat_vals = raw_shap[0, :]
                else:
                    feat_vals = raw_shap
        except Exception as ex:
            print("SHAP explainer call error:", ex)

    # Fallback to decision path tree contributions if SHAP package failed
    if feat_vals is None:
        try:
            feat_vals = compute_tree_contributions(model, input_df)
            base_val = float(np.mean([t.tree_.value[0, 0, 1] / max(t.tree_.value[0, 0].sum(), 1) for t in model.estimators_]))
        except Exception as ex:
            print("Fallback tree contributions error:", ex)
            feat_vals = [0] * len(model_feature_columns)

    feature_names_readable = {
        'cuisine_avg_success_rate': 'Cuisine Historical Success Rate',
        'location_avg_success_rate': 'Location Historical Success Rate',
        'cost_log': 'Price Bracket (Cost for Two)',
        'primary_cuisine_enc': 'Primary Cuisine Category',
        'location_avg_sentiment': 'Neighbourhood Sentiment Benchmark',
        'book_table': 'Table Reservation Support',
        'rest_type_enc': 'Restaurant Format/Type',
        'location_enc': 'Geographic Neighbourhood',
        'price_bracket_competition': 'Price-Tier Competition Density',
        'num_cuisines': 'Cuisine Selection Diversity',
        'online_order': 'Online Delivery Channel'
    }

    for col, val in zip(model_feature_columns, feat_vals):
        impact_pct = round(float(val) * 100, 2)
        readable_name = feature_names_readable.get(col, col)
        shap_explanation.append({
            "feature": col,
            "name": readable_name,
            "impact": impact_pct,
            "direction": "positive" if impact_pct >= 0 else "negative"
        })
    
    shap_explanation.sort(key=lambda x: abs(x['impact']), reverse=True)

    return {
        "probability": float(success_probability),
        "is_promising": is_promising,
        "optimal_threshold": float(optimal_threshold),
        "base_value": round(float(base_val) * 100, 1),
        "market_breakdown": {
            "cuisine_success_rate": round(float(c_success) * 100, 1),
            "location_success_rate": round(float(loc_success) * 100, 1),
            "location_sentiment": round(float(loc_sentiment), 2),
            "price_bracket_competition": int(pb_comp)
        },
        "shap_explanation": shap_explanation
    }

@app.get("/locations")
def get_locations():
    if le_location is None:
        return {"locations": ['Indiranagar', 'Koramangala 5th Block', 'BTM', 'Jayanagar']}
    return {"locations": sorted([str(item) for item in le_location.classes_])}

@app.get("/metadata")
def get_metadata():
    return {
        "locations": sorted([str(item) for item in le_location.classes_]) if le_location is not None else ['Indiranagar', 'Koramangala 5th Block', 'BTM', 'Jayanagar'],
        "rest_types": sorted([str(item) for item in le_rest.classes_]) if le_rest is not None else ['Casual Dining', 'Cafe', 'Quick Bites', 'Fine Dining'],
        "cuisines": sorted([str(item) for item in le_cuisine.classes_]) if le_cuisine is not None else ['North Indian', 'South Indian', 'Chinese', 'Italian', 'Continental']
    }
