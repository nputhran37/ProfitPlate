# !pip install streamlit pandas scikit-learn joblib

import streamlit as st
import pandas as pd
import joblib

# Load the trained model and feature columns
@st.cache_resource
def load_model_and_columns():
    model = joblib.load('zomato_rf_model.pkl')
    columns = joblib.load('model_columns.pkl')
    return model, columns

final_rf_model, model_feature_columns = load_model_and_columns()

def predict_restaurant_success(
    online_order_str, book_table_str, votes, cost_for_two, 
    location_str, cuisines_str, dish_liked_str, model, feature_columns
):
    """
    Predicts the probability of success for a hypothetical restaurant.

    Args:
        online_order_str (str): 'Yes' or 'No'
        book_table_str (str): 'Yes' or 'No'
        votes (int): Number of votes.
        cost_for_two (float): Approximate cost for two people.
        location_str (str): Location of the restaurant (e.g., 'Indiranagar').
        cuisines_str (str): Comma-separated string of cuisines (e.g., 'Italian, Cafe').
        dish_liked_str (str): Comma-separated string of liked dishes (e.g., 'Pizza, Pasta, Coffee').
        model: The trained scikit-learn model (e.g., final_rf_model).
        feature_columns (pd.Index): The columns used to train the model (e.g., X_train.columns).

    Returns:
        float: Predicted probability of success.
    """

    # Convert string inputs to numerical format
    online_order = 1 if online_order_str.lower() == 'yes' else 0
    book_table = 1 if book_table_str.lower() == 'yes' else 0
    num_cuisines = len(cuisines_str.split(', ')) if cuisines_str else 0
    num_dishes_liked = len(dish_liked_str.split(', ')) if dish_liked_str else 0

    # Create a dictionary for the new restaurant data
    data = {
        'online_order': online_order,
        'book_table': book_table,
        'votes': votes,
        'approx_cost(for two people)': cost_for_two,
        'num_cuisines': num_cuisines,
        'num_dishes_liked': num_dishes_liked
    }

    # Initialize a DataFrame for prediction with all feature columns from training data, set to 0
    input_df = pd.DataFrame(0, index=[0], columns=feature_columns)

    # Populate the known features
    for key, value in data.items():
        if key in input_df.columns:
            input_df[key] = value

    # Handle one-hot encoding for location
    location_col_name = f'location_{location_str}'
    if location_col_name in input_df.columns:
        input_df[location_col_name] = 1
    # If location not in trained columns, it will remain 0, which is handled implicitly.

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

    # Get unique locations from the model's feature columns
    # Assuming location columns start with 'location_'
    available_locations = [col.replace('location_', '') for col in model_feature_columns if col.startswith('location_')]
    location = st.selectbox('Location', sorted(available_locations))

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