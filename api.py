import pandas as pd
import joblib
from fastapi import FastAPI
from pydantic import BaseModel
from fastapi.middleware.cors import CORSMiddleware
import os

app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],  # Allows all origins
    allow_credentials=True,
    allow_methods=["*"],  # Allows all methods
    allow_headers=["*"],  # Allows all headers
)

# Load model and columns
def load_model_and_columns():
    model_path = os.path.join(os.path.dirname(__file__), 'zomato_rf_model.pkl')
    columns_path = os.path.join(os.path.dirname(__file__), 'model_columns.pkl')
    
    if os.path.exists(model_path) and os.path.exists(columns_path):
        model = joblib.load(model_path)
        columns = joblib.load(columns_path)
        return model, columns
    return None, None

model, model_feature_columns = load_model_and_columns()

class PredictionRequest(BaseModel):
    online_order: str
    book_table: str
    votes: int
    cost_for_two: float
    location: str
    cuisines: str
    dish_liked: str

@app.post("/predict")
def predict(request: PredictionRequest):
    if not model or not model_feature_columns:
        return {"error": "Model files not found. Please train the model first."}
        
    online_order_val = 1 if request.online_order.lower() == 'yes' else 0
    book_table_val = 1 if request.book_table.lower() == 'yes' else 0
    num_cuisines = len(request.cuisines.split(', ')) if request.cuisines else 0
    num_dishes_liked = len(request.dish_liked.split(', ')) if request.dish_liked else 0

    data = {
        'online_order': online_order_val,
        'book_table': book_table_val,
        'votes': request.votes,
        'approx_cost(for two people)': request.cost_for_two,
        'num_cuisines': num_cuisines,
        'num_dishes_liked': num_dishes_liked
    }

    input_df = pd.DataFrame(0, index=[0], columns=model_feature_columns)

    for key, value in data.items():
        if key in input_df.columns:
            input_df[key] = value

    location_col_name = f'location_{request.location}'
    if location_col_name in input_df.columns:
        input_df[location_col_name] = 1

    success_probability = model.predict_proba(input_df)[:, 1][0]
    return {"probability": float(success_probability)}

@app.get("/locations")
def get_locations():
    if not model_feature_columns:
        return {"locations": ['Indiranagar', 'Koramangala 5th Block', 'BTM', 'Jayanagar']}
    available_locations = [col.replace('location_', '') for col in model_feature_columns if col.startswith('location_')]
    return {"locations": sorted(available_locations)}
