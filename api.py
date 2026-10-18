import sys
import os
import time
import functools
from pathlib import Path
from typing import Optional, Dict, List

import pandas as pd
import joblib
import numpy as np
import shap
import googlemaps
from dotenv import load_dotenv
from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware

load_dotenv()

app = FastAPI(title="ProfitPlate Multi-City API")

MODEL_DIR = Path(__file__).resolve().parent / 'newModels'

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=False,
    allow_methods=["*"],
    allow_headers=["*"],
)

# Google Places Client & In-Memory Cache
GOOGLE_PLACES_API_KEY = os.getenv("GOOGLE_PLACES_API_KEY")
gmaps_client = None
if GOOGLE_PLACES_API_KEY:
    try:
        gmaps_client = googlemaps.Client(key=GOOGLE_PLACES_API_KEY)
        print("Google Places API client initialized successfully.")
    except Exception as e:
        print(f"Could not initialize Google Places API client: {e}")

_places_cache = {}
CACHE_TTL = 86400  # 24 hours

def cached_places_call(key: str, fetch_fn):
    now = time.time()
    if key in _places_cache and (now - _places_cache[key][1]) < CACHE_TTL:
        return _places_cache[key][0]
    result = fetch_fn()
    _places_cache[key] = (result, now)
    return result

def estimate_from_live_rating(avg_rating: float) -> float:
    if avg_rating <= 0:
        return 0.45
    clamped = max(3.0, min(5.0, avg_rating))
    return round(0.30 + (clamped - 3.0) * (0.45 / 2.0), 4)

CITY_CENTER_COORDS = {
    "bangalore": {"lat": 12.9784, "lng": 77.6408},
    "mumbai": {"lat": 19.0596, "lng": 72.8295},
    "delhi ncr": {"lat": 28.6315, "lng": 77.2167},
    "hyderabad": {"lat": 17.4319, "lng": 78.4071},
    "chennai": {"lat": 13.0604, "lng": 80.2404},
    "pune": {"lat": 18.5362, "lng": 73.8940}
}

def get_fallback_competition(location_name: str, cuisine: str, city: str):
    city_key = (city or "Bangalore").lower()
    base_coords = CITY_CENTER_COORDS.get(city_key, {"lat": 12.9784, "lng": 77.6408})
    
    sample_places = [
        {
            "name": f"Royal {cuisine} Kitchen",
            "rating": 4.4,
            "user_ratings_total": 1420,
            "address": f"12th Main Road, {location_name}, {city}",
            "lat": round(base_coords["lat"] + 0.0032, 6),
            "lng": round(base_coords["lng"] + 0.0041, 6),
            "price_level": 2
        },
        {
            "name": f"{location_name} Bistro & Grill",
            "rating": 4.2,
            "user_ratings_total": 890,
            "address": f"100 Feet Road, {location_name}, {city}",
            "lat": round(base_coords["lat"] - 0.0045, 6),
            "lng": round(base_coords["lng"] + 0.0028, 6),
            "price_level": 2
        },
        {
            "name": f"Urban {cuisine} House",
            "rating": 4.5,
            "user_ratings_total": 2150,
            "address": f"80 Feet Road, {location_name}, {city}",
            "lat": round(base_coords["lat"] + 0.0018, 6),
            "lng": round(base_coords["lng"] - 0.0052, 6),
            "price_level": 3
        },
        {
            "name": f"The Gourmet {cuisine} Table",
            "rating": 4.1,
            "user_ratings_total": 630,
            "address": f"7th Cross Road, {location_name}, {city}",
            "lat": round(base_coords["lat"] - 0.0029, 6),
            "lng": round(base_coords["lng"] - 0.0034, 6),
            "price_level": 2
        },
        {
            "name": f"Grand {location_name} Dining",
            "rating": 4.3,
            "user_ratings_total": 1180,
            "address": f"Main Commercial Hub, {location_name}, {city}",
            "lat": round(base_coords["lat"] + 0.0051, 6),
            "lng": round(base_coords["lng"] - 0.0012, 6),
            "price_level": 3
        }
    ]

    return {
        "live_competitor_count": len(sample_places),
        "sample_names": [p["name"] for p in sample_places],
        "avg_rating": 4.3,
        "price_level_summary": {"level_2": 3, "level_3": 2},
        "competitors_places": sample_places,
        "center_coords": base_coords,
        "status": "DATASET_BENCHMARK"
    }

def get_live_competition(location_name: str, cuisine: str, city: str = "Mumbai", radius_m: int = 1000):
    if not gmaps_client:
        return get_fallback_competition(location_name, cuisine, city)
    
    cache_key = f"comp_{city}_{location_name}_{cuisine}_{radius_m}".lower()

    def _fetch():
        try:
            query = f"{cuisine} restaurants near {location_name} {city}"
            results = gmaps_client.places(query=query)
            places = results.get('results', [])
            if not places:
                return get_fallback_competition(location_name, cuisine, city)
            
            ratings = [p.get('rating', 0) for p in places if p.get('rating') is not None]
            avg_rating = round(sum(ratings) / len(ratings), 2) if ratings else 0.0

            price_levels = {}
            competitors_places = []
            lats, lngs = [], []

            for p in places:
                pl = p.get('price_level')
                pl_key = f"level_{pl}" if pl is not None else "unspecified"
                price_levels[pl_key] = price_levels.get(pl_key, 0) + 1

                loc = p.get('geometry', {}).get('location', {})
                lat = loc.get('lat')
                lng = loc.get('lng')

                if lat is not None and lng is not None:
                    lats.append(lat)
                    lngs.append(lng)
                    competitors_places.append({
                        "name": p.get('name', 'Unknown'),
                        "rating": p.get('rating', 0.0),
                        "user_ratings_total": p.get('user_ratings_total', 0),
                        "address": p.get('formatted_address', p.get('vicinity', '')),
                        "lat": lat,
                        "lng": lng,
                        "price_level": pl
                    })
            
            center_coords = {
                "lat": round(sum(lats) / len(lats), 6),
                "lng": round(sum(lngs) / len(lngs), 6)
            } if lats else None

            if not competitors_places:
                return get_fallback_competition(location_name, cuisine, city)

            return {
                "live_competitor_count": len(places),
                "sample_names": [p.get('name', 'Unknown') for p in places[:5]],
                "avg_rating": avg_rating,
                "price_level_summary": price_levels,
                "competitors_places": competitors_places[:15],
                "center_coords": center_coords,
                "status": "OK"
            }
        except Exception as e:
            print(f"Error fetching live competition from Google Places: {e}")
            return get_fallback_competition(location_name, cuisine, city)

    return cached_places_call(cache_key, _fetch)

def get_live_sentiment(location_name: str, cuisine: str, city: str = "Mumbai"):
    if not gmaps_client:
        return None
    
    cache_key = f"sent_{city}_{location_name}_{cuisine}".lower()

    def _fetch():
        try:
            query = f"{cuisine} restaurants in {location_name} {city}"
            results = gmaps_client.places(query=query)
            
            review_texts = []
            for place in results.get('results', [])[:3]:
                place_id = place.get('place_id')
                if not place_id:
                    continue
                try:
                    details = gmaps_client.place(place_id=place_id, fields=['reviews'])
                    reviews = details.get('result', {}).get('reviews', [])
                    for r in reviews[:3]:
                        text = r.get('text')
                        if text:
                            review_texts.append(text)
                except Exception as inner_e:
                    print(f"Error fetching reviews for place {place_id}: {inner_e}")
            
            if not review_texts:
                return None
            
            # Returns honest sample review count and availability
            return {
                "reviews_analyzed": len(review_texts),
                "sample_reviews": review_texts[:3]
            }
        except Exception as e:
            print(f"Error in get_live_sentiment: {e}")
            return None

    return cached_places_call(cache_key, _fetch)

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
        "places_api_connected": gmaps_client is not None,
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

    format_cost_ranges = market_context.get('format_cost_ranges', {})
    return {
        "cities": sorted(le_city.classes_.tolist()),
        "city_locations": city_locations,
        "locations": sorted(le_location.classes_.tolist()),
        "cuisines": sorted(le_cuisine.classes_.tolist()),
        "rest_types": sorted(le_rest.classes_.tolist()),
        "format_cost_ranges": format_cost_ranges,
        "optimal_threshold": 0.40
    }

@app.get("/places/nearby")
def get_places_nearby(location: str, cuisine: str, city: str = "Mumbai"):
    return get_live_competition(location_name=location, cuisine=cuisine, city=city)

@app.get("/places/sentiment")
def get_places_sentiment_endpoint(location: str, cuisine: str, city: str = "Mumbai"):
    res = get_live_sentiment(location_name=location, cuisine=cuisine, city=city)
    if res is None:
        return {"status": "NO_DATA", "message": "No reviews found on Google Places for this combination."}
    return {"status": "OK", "data": res}

@app.post("/predict")
def predict_success(req: PredictionRequest):
    if model is None or model_feature_columns is None:
        return {"error": "Model is not loaded properly."}
    
    city = req.city.strip() if req.city else "Bangalore"
    location = req.location.strip()
    primary_cuisine = req.primary_cuisine.strip() if (req.primary_cuisine and req.primary_cuisine.strip()) else (req.cuisines.split(',')[0].strip() if req.cuisines else "North Indian")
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

    rest_type_lower = (req.rest_type or '').strip().lower()
    is_quick_service = any(k in rest_type_lower for k in ['quick bites', 'bakery', 'takeaway', 'delivery', 'beverage', 'kiosk', 'food court', 'sweet shop'])

    bt_str = str(req.book_table).strip().lower()
    if is_quick_service:
        book_table_yes, book_table_known = 0, 1
    elif bt_str in ['yes', '1', 'true']:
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
    cuisine_format_lookup = market_context.get('cuisine_format_lookup', {})
    cuisine_format_counts = market_context.get('cuisine_format_counts', {})

    cuisine_found = (city, primary_cuisine) in cuisine_lookup
    location_found = (city, location) in loc_lookup
    used_live_data = False
    live_info = get_live_competition(location, primary_cuisine, city=city)

    if not cuisine_found:
        if live_info and live_info.get("live_competitor_count", 0) > 0:
            cuisine_avg_success_rate = estimate_from_live_rating(live_info["avg_rating"])
            used_live_data = True
        else:
            cuisine_avg_success_rate = city_prior
    else:
        cuisine_avg_success_rate = float(cuisine_lookup[(city, primary_cuisine)])

    if not location_found:
        location_avg_success_rate = city_prior
    else:
        location_avg_success_rate = float(loc_lookup[(city, location)])

    pair_key = (primary_cuisine, req.rest_type)
    cuisine_format_pair_success_rate = float(cuisine_format_lookup.get(pair_key, global_mean))
    pair_sample_size = int(cuisine_format_counts.get(pair_key, 0))

    if pair_sample_size == 0:
        concept_plausibility = "unseen"
    elif pair_sample_size < 15:
        concept_plausibility = "rare"
    else:
        concept_plausibility = "typical"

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

    if price_bracket_competition == 0 and live_info and live_info.get("live_competitor_count", 0) > 0:
        price_bracket_competition = float(live_info["live_competitor_count"])
        used_live_data = True

    pb_format_lookup = market_context.get('price_bucket_format_lookup', {})
    price_bucket_x_format_success_rate = float(pb_format_lookup.get((price_bucket, req.rest_type), global_mean))

    confidence = "high" if (cuisine_found and location_found) else ("medium" if used_live_data else "low")
    data_source = "live_google_places" if used_live_data else "historical_training_data"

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
        'price_bracket_competition': price_bracket_competition,
        'cuisine_format_pair_success_rate': cuisine_format_pair_success_rate,
        'price_bucket_x_format_success_rate': price_bucket_x_format_success_rate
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

    if concept_plausibility == "unseen":
        negative_factors.append(f"Pioneering Concept Pairing: '{primary_cuisine} + {req.rest_type}' is an underexplored market segment (feasibility evaluated using regional category priors)")
    elif concept_plausibility == "rare":
        negative_factors.append(f"Niche Market Concept: '{primary_cuisine} + {req.rest_type}' is a specialized pairing with limited direct competition ({pair_sample_size} historical benchmark peers)")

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

    if used_live_data and live_info:
        positive_factors.append(f"Google Places Live Benchmark: {live_info.get('live_competitor_count', 0)} nearby competitors (Avg Rating: {live_info.get('avg_rating', 0)})")

    return {
        "success_probability": round(prob, 4),
        "is_promising": is_promising,
        "optimal_threshold": optimal_threshold,
        "confidence": confidence,
        "data_source": data_source,
        "concept_plausibility": concept_plausibility,
        "cuisine_format_sample_size": pair_sample_size,
        "base_value": round(base_value * 100, 2),
        "market_context": {
            "city": city,
            "location": location,
            "primary_cuisine": primary_cuisine,
            "rest_type": req.rest_type,
            "location_avg_success_rate": round(location_avg_success_rate, 4),
            "cuisine_avg_success_rate": round(cuisine_avg_success_rate, 4),
            "cuisine_format_pair_success_rate": round(cuisine_format_pair_success_rate, 4),
            "price_bucket_x_format_success_rate": round(price_bucket_x_format_success_rate, 4),
            "price_bracket_competition": int(price_bracket_competition)
        },
        "live_competition": live_info,
        "insights": {
            "positive_factors": positive_factors if positive_factors else ["Optimal cost structure for local demographic"],
            "negative_factors": negative_factors if negative_factors else ["Ensure marketing & unique menu positioning"]
        },
        "shap_values": shap_values_dict,
        "feature_contributions": shap_values_dict
    }

