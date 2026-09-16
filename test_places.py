import os
import sys
import googlemaps
from dotenv import load_dotenv

# Ensure Windows stdout prints UTF-8 cleanly
sys.stdout.reconfigure(encoding='utf-8')

load_dotenv()
api_key = os.getenv("GOOGLE_PLACES_API_KEY")

print("=" * 60)
print("ProfitPlate - Standalone Google Places API Test")
print("=" * 60)

if not api_key:
    print("Error: GOOGLE_PLACES_API_KEY is missing from .env file!")
    exit(1)

print(f"API Key Loaded: {api_key[:6]}...{api_key[-4:]}")

try:
    gmaps = googlemaps.Client(key=api_key)
    query = "restaurants in Borivali West Mumbai"
    print(f"\nSending gmaps.places(query='{query}')...")
    
    response = gmaps.places(query=query)
    status = response.get('status')
    results = response.get('results', [])
    
    print(f"\nResponse Status: {status}")
    
    if status == 'OK':
        print(f"[SUCCESS] Found {len(results)} places on Google Maps!")
        print("\nSample Nearby Restaurants:")
        print("-" * 60)
        for idx, place in enumerate(results[:5], 1):
            name = place.get('name')
            rating = place.get('rating', 'N/A')
            reviews_count = place.get('user_ratings_total', 'N/A')
            address = place.get('formatted_address', 'N/A')
            price_level = place.get('price_level', 'N/A')
            print(f"{idx}. {name}")
            print(f"   Rating: {rating} ({reviews_count} reviews)")
            print(f"   Address: {address}")
            print(f"   Price Level: {price_level}")
            print("-" * 60)
    elif status == 'REQUEST_DENIED':
        print("ERROR: REQUEST_DENIED. Check if 'Places API' is enabled in your Google Cloud Console.")
        print(f"Details: {response.get('error_message', 'No error message provided.')}")
    else:
        print(f"Status: {status}")
        if 'error_message' in response:
            print(f"Error Message: {response['error_message']}")

except Exception as e:
    print(f"Exception occurred: {e}")
