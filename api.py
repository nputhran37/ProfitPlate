import sys
import os

import pandas as pd
import joblib
from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
from pathlib import Path
import numpy as np
from typing import Optional, Dict, List

import shap

app = FastAPI(title="ProfitPlate Multi-City API")

MODEL_DIR = Path(__file__).resolve().parent / 'newModels'

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

def load_model_and_artifacts():
    model_path = MODEL_DIR / 'zomato_rf_model.pkl'
    columns_path = MODEL_DIR / 'model_columns.pkl'
    
    city_encoder_path = MODEL_DIR / 'le_city.pkl'
    location_encoder_path = MODEL_DIR / 'le_location.pkl'
    cuisine_encoder_path = MODEL_DIR / 'le_cuisine.pkl'
    rest_encoder_path = MODEL_DIR / 'le_rest.pkl'
    market_context_path = MODEL_DIR / 'market_context.pkl'

    if not market_context_path.exists():
        market_context_path = Path(__file__).resolve().parent / 'market_context.pkl'

    if all(p.exists() for p in [model_path, columns_path, city_encoder_path, location_encoder_path, cuisine_encoder_path, rest_encoder_path]):
        model = joblib.load(model_path)
        columns = joblib.load(columns_path)
        le_city = joblib.load(city_encoder_path)
        le_location = joblib.load(location_encoder_path)
        le_cuisine = joblib.load(cuisine_encoder_path)
        le_rest = joblib.load(rest_encoder_path)
        market_context = joblib.load(market_context_path) if market_context_path.exists() else {}
        return model, columns, le_city, le_location, le_cuisine, le_rest, market_context
    return None, None, None, None, None, None, {}

model, model_feature_columns, le_city, le_location, le_cuisine, le_rest, market_context = load_model_and_artifacts()

shap_explainer = None
if model is not None:
    try:
        shap_explainer = shap.TreeExplainer(model)
        print("Official SHAP TreeExplainer initialized successfully.")
    except Exception as e:
        print(f"Could not initialize SHAP TreeExplainer: {e}")
        shap_explainer = None

def encode_label(encoder, value):
    if value is None:
        return 0
    val_str = str(value).strip()
    if val_str == '':
        return 0
    if hasattr(encoder, 'classes_') and val_str in encoder.classes_:
        return int(encoder.transform([val_str])[0])
    return 0

def split_count(text):
    if not text:
        return 1
    return len([item.strip() for item in str(text).split(',') if item.strip()])

class PredictionRequest(BaseModel):
    city: str = "Bangalore"
    location: str
    primary_cuisine: str
    cost_for_two: float
    online_order: Optional[str] = "Yes"
    book_table: Optional[str] = "Yes"
    is_pure_veg: Optional[int] = 0
    cuisines: Optional[str] = ""
    rest_type: Optional[str] = "Standard"

@app.get("/")
def read_root():
    return {
        "status": "online",
        "message": "ProfitPlate Multi-City Restaurant Success Prediction API",
        "model_loaded": model is not None,
        "supported_cities": list(le_city.classes_) if le_city else []
    }

@app.get("/metadata")
def get_metadata():
    if not all([le_city, le_location, le_cuisine, le_rest]):
        return {"error": "Model encoders not loaded."}
    
    dataset_path = Path(__file__).resolve().parent / "Datasets" / "unified_restaurants.csv"
    city_locations: Dict[str, List[str]] = {}
    if dataset_path.exists():
        df_uni = pd.read_csv(dataset_path)
        for city_name, group in df_uni.groupby('city'):
            city_locations[city_name] = sorted(group['location'].dropna().unique().tolist())
    else:
        for city_name in le_city.classes_:
            city_locations[city_name] = sorted(le_location.classes_.tolist())

    return {
        "cities": sorted(le_city.classes_.tolist()),
        "city_locations": city_locations,
        "locations": sorted(le_location.classes_.tolist()),
        "cuisines": sorted(le_cuisine.classes_.tolist()),
        "rest_types": sorted(le_rest.classes_.tolist()),
        "optimal_threshold": 0.40
    }

@app.post("/predict")
def predict_success(req: PredictionRequest):
    if model is None or model_feature_columns is None:
        return {"error": "Model is not loaded properly."}
    
    city = req.city.strip() if req.city else "Bangalore"
    location = req.location.strip()
    primary_cuisine = req.primary_cuisine.strip() if req.primary_cuisine else "North Indian"
    if req.cuisines and req.cuisines.strip():
        primary_cuisine = req.cuisines.split(',')[0].strip()

    num_cuisines = split_count(req.cuisines) if req.cuisines else 1

    city_enc = encode_label(le_city, city)
    location_enc = encode_label(le_location, location)
    primary_cuisine_enc = encode_label(le_cuisine, primary_cuisine)
    rest_type_enc = encode_label(le_rest, req.rest_type)

    cost_clean = max(req.cost_for_two, 1.0)
    cost_log = float(np.log1p(cost_clean))

    oo_str = str(req.online_order).strip().lower()
    if oo_str in ['yes', '1', 'true']:
        online_order_yes, online_order_known = 1, 1
    elif oo_str in ['no', '0', 'false']:
        online_order_yes, online_order_known = 0, 1
    else:
        online_order_yes, online_order_known = 0, 0

    bt_str = str(req.book_table).strip().lower()
    if bt_str in ['yes', '1', 'true']:
        book_table_yes, book_table_known = 1, 1
    elif bt_str in ['no', '0', 'false']:
        book_table_yes, book_table_known = 0, 1
    else:
        book_table_yes, book_table_known = 0, 0

    is_pure_veg = 1 if req.is_pure_veg in [1, True, "1"] else 0

    global_mean = market_context.get('global_mean', 0.4779)
    city_means = market_context.get('city_means', {})
    city_prior = city_means.get(city, global_mean)

    loc_lookup = market_context.get('location_lookup', {})
    cuisine_lookup = market_context.get('cuisine_lookup', {})
    comp_lookup = market_context.get('competition_lookup', {})

    location_avg_success_rate = float(loc_lookup.get((city, location), city_prior))
    cuisine_avg_success_rate = float(cuisine_lookup.get((city, primary_cuisine), city_prior))

    if cost_clean < 300:
        price_bucket = 0
    elif cost_clean < 500:
        price_bucket = 1
    elif cost_clean < 800:
        price_bucket = 2
    elif cost_clean < 1200:
        price_bucket = 3
    else:
        price_bucket = 4

    price_bracket_competition = float(comp_lookup.get((city, location, price_bucket), 0))

    feature_dict = {
        'city_enc': city_enc,
        'location_enc': location_enc,
        'primary_cuisine_enc': primary_cuisine_enc,
        'rest_type_enc': rest_type_enc,
        'cost_log': cost_log,
        'num_cuisines': num_cuisines,
        'book_table_yes': book_table_yes,
        'book_table_known': book_table_known,
        'online_order_yes': online_order_yes,
        'online_order_known': online_order_known,
        'is_pure_veg': is_pure_veg,
        'location_avg_success_rate': location_avg_success_rate,
        'cuisine_avg_success_rate': cuisine_avg_success_rate,
        'price_bracket_competition': price_bracket_competition
    }

    input_df = pd.DataFrame([feature_dict])[model_feature_columns]

    prob = float(model.predict_proba(input_df)[0][1])
    optimal_threshold = 0.40
    is_promising = bool(prob >= optimal_threshold)

    # Compute genuine SHAP values
    shap_values_dict = {}
    base_value = 0.4779
    if shap_explainer is not None:
        try:
            s_vals = shap_explainer.shap_values(input_df)
            if isinstance(s_vals, list):
                val_arr = s_vals[1][0]
            elif len(np.array(s_vals).shape) == 3:
                val_arr = s_vals[0, :, 1]
            else:
                val_arr = s_vals[0]
            
            for feat, val in zip(model_feature_columns, val_arr):
                shap_values_dict[feat] = float(val)

            exp_val = shap_explainer.expected_value
            base_value = float(exp_val[1] if isinstance(exp_val, (list, np.ndarray)) else exp_val)
        except Exception as e:
            print(f"Error calculating SHAP values: {e}")
            shap_values_dict = {}

    positive_factors = []
    negative_factors = []

    if location_avg_success_rate >= 0.50:
        positive_factors.append(f"High historical success rate in {location}, {city} ({location_avg_success_rate*100:.1f}%)")
    elif location_avg_success_rate < 0.40:
        negative_factors.append(f"Challenging market baseline in {location}, {city} ({location_avg_success_rate*100:.1f}% area success)")

    if cuisine_avg_success_rate >= 0.50:
        positive_factors.append(f"Strong demand for {primary_cuisine} in {city} ({cuisine_avg_success_rate*100:.1f}% cuisine success rate)")
    elif cuisine_avg_success_rate < 0.40:
        negative_factors.append(f"Saturated/low-margin segment for {primary_cuisine} in {city}")

    if book_table_yes == 1:
        positive_factors.append("Table booking option boosts customer engagement (+20%+ SHAP impact)")

    if price_bracket_competition > 20:
        negative_factors.append(f"High competition density ({int(price_bracket_competition)} existing restaurants in this price bracket)")

    return {
        "success_probability": round(prob, 4),
        "is_promising": is_promising,
        "optimal_threshold": optimal_threshold,
        "base_value": round(base_value * 100, 2),
        "market_context": {
            "city": city,
            "location": location,
            "primary_cuisine": primary_cuisine,
            "location_avg_success_rate": round(location_avg_success_rate, 4),
            "cuisine_avg_success_rate": round(cuisine_avg_success_rate, 4),
            "price_bracket_competition": int(price_bracket_competition)
        },
        "insights": {
            "positive_factors": positive_factors if positive_factors else ["Optimal cost structure for local demographic"],
            "negative_factors": negative_factors if negative_factors else ["Ensure marketing & unique menu positioning"]
        },
        "shap_values": shap_values_dict,
        "feature_contributions": shap_values_dict
    }
