import sys
import re
import csv
from pathlib import Path
import pandas as pd
import numpy as np

def clean_cost(val):
    if pd.isna(val):
        return np.nan
    val_str = str(val).replace(',', '').replace('₹', '').replace('for two', '').strip()
    digits = re.findall(r'\d+', val_str)
    if digits:
        try:
            return float(digits[0])
        except ValueError:
            return np.nan
    return np.nan

def get_primary_cuisine(text):
    if pd.isna(text) or not str(text).strip():
        return 'Unknown'
    return str(text).split(',')[0].strip()

def get_num_cuisines(text):
    if pd.isna(text) or not str(text).strip():
        return 1
    return len([item.strip() for item in str(text).split(',') if item.strip()])

def main():
    print("=" * 75)
    print("ProfitPlate - Datasets Merging & Preprocessing (Zomato + Swiggy Tier-1)")
    print("=" * 75)

    base_dir = Path(__file__).resolve().parent
    zomato_path = base_dir / "Datasets" / "zomato.csv"
    swiggy_path = base_dir / "Datasets" / "swiggy_file.csv"
    output_csv = base_dir / "Datasets" / "unified_restaurants.csv"

    if not zomato_path.exists() or not swiggy_path.exists():
        print(f"Error: Datasets missing. Check {zomato_path} and {swiggy_path}")
        sys.exit(1)

    print("1. Processing Zomato Dataset...")
    csv.field_size_limit(sys.maxsize)
    z_cols = [
        'name', 'online_order', 'book_table', 'rate',
        'location', 'rest_type', 'cuisines',
        'approx_cost(for two people)'
    ]
    z_df = pd.read_csv(zomato_path, usecols=z_cols, engine='python', on_bad_lines='skip')
    print(f"   Raw Zomato rows: {len(z_df)}")

    # Clean Zomato ratings & target
    z_df = z_df.dropna(subset=['rate']).copy()
    z_df = z_df[~z_df['rate'].astype(str).str.strip().isin(['NEW', '-'])].copy()
    z_df['rate_clean'] = z_df['rate'].apply(lambda x: str(x).replace('/5', '').strip()).astype(float)
    z_df['success'] = (z_df['rate_clean'] > 3.70).astype(int)

    # Standardize columns
    z_processed = pd.DataFrame()
    z_processed['name'] = z_df['name'].fillna('Unknown').astype(str).str.strip()
    z_processed['city'] = 'Bangalore'
    z_processed['location'] = z_df['location'].fillna('Unknown').astype(str).str.strip()
    z_processed['rest_type'] = z_df['rest_type'].fillna('Unknown').astype(str).str.strip()
    z_processed['primary_cuisine'] = z_df['cuisines'].apply(get_primary_cuisine)
    z_processed['num_cuisines'] = z_df['cuisines'].apply(get_num_cuisines)
    z_processed['cost_for_two'] = z_df['approx_cost(for two people)'].apply(clean_cost)
    
    # 2-column binary operational encoding
    z_processed['book_table_yes'] = z_df['book_table'].astype(str).str.strip().str.lower().apply(lambda x: 1 if x == 'yes' else 0)
    z_processed['book_table_known'] = 1
    z_processed['online_order_yes'] = z_df['online_order'].astype(str).str.strip().str.lower().apply(lambda x: 1 if x == 'yes' else 0)
    z_processed['online_order_known'] = 1
    
    # Pure veg flag
    z_processed['is_pure_veg'] = (
        z_df['cuisines'].astype(str).str.contains('Veg', case=False, na=False) |
        z_df['rest_type'].astype(str).str.contains('Veg', case=False, na=False)
    ).astype(int)
    
    z_processed['rate_clean'] = z_df['rate_clean']
    z_processed['success'] = z_df['success']
    z_processed['data_source'] = 'zomato'

    print(f"   Cleaned Zomato rows: {len(z_processed)} (Target success rate: {z_processed['success'].mean()*100:.1f}%)")

    print("\n2. Processing Swiggy Dataset...")
    s_df = pd.read_csv(swiggy_path, low_memory=False)
    print(f"   Raw Swiggy rows: {len(s_df)}")

    # Clean Swiggy ratings & target
    s_rate = pd.to_numeric(s_df['Rating'], errors='coerce')
    s_valid_mask = s_rate.notna()
    s_df = s_df[s_valid_mask].copy()
    s_df['rate_clean'] = s_rate[s_valid_mask]
    s_df['success'] = (s_df['rate_clean'] >= 4.2).astype(int)

    # City mapping (Delhi NCR normalization)
    ncr_pattern = r'delhi|gurgaon|gurugram|noida|ghaziabad|faridabad'
    s_raw_city = s_df['Location'].fillna('Unknown').astype(str).str.strip()
    s_is_ncr = s_raw_city.str.contains(ncr_pattern, case=False, regex=True)
    
    s_city = s_raw_city.copy()
    s_city[s_is_ncr] = 'Delhi NCR'
    s_df['city'] = s_city

    # Filter Tier-1 Metros only
    tier1_cities = ['Mumbai', 'Bangalore', 'Delhi NCR', 'Hyderabad', 'Chennai', 'Pune']
    s_df = s_df[s_df['city'].isin(tier1_cities)].copy()

    s_processed = pd.DataFrame()
    s_processed['name'] = s_df['Restaurant Name'].fillna('Unknown').astype(str).str.strip()
    s_processed['city'] = s_df['city']
    s_processed['location'] = s_df['Area'].fillna('Unknown').astype(str).str.strip()
    s_processed['rest_type'] = 'Standard'
    s_processed['primary_cuisine'] = s_df['Cuisine'].apply(get_primary_cuisine)
    s_processed['num_cuisines'] = s_df['Cuisine'].apply(get_num_cuisines)
    s_processed['cost_for_two'] = s_df['Average Price'].apply(clean_cost)

    # 2-column binary operational encoding (Swiggy = unrecorded)
    s_processed['book_table_yes'] = 0
    s_processed['book_table_known'] = 0
    s_processed['online_order_yes'] = 0
    s_processed['online_order_known'] = 0

    s_processed['is_pure_veg'] = s_df['Pure Veg'].astype(str).str.strip().str.lower().apply(lambda x: 1 if x == 'yes' else 0)
    s_processed['rate_clean'] = s_df['rate_clean']
    s_processed['success'] = s_df['success']
    s_processed['data_source'] = 'swiggy'

    print(f"   Cleaned Swiggy Tier-1 rows: {len(s_processed)} (Target success rate: {s_processed['success'].mean()*100:.1f}%)")

    print("\n3. Combining Datasets...")
    unified_df = pd.concat([z_processed, s_processed], ignore_index=True)

    # Fill cost median per city
    city_cost_medians = unified_df.groupby('city')['cost_for_two'].transform('median')
    global_cost_median = unified_df['cost_for_two'].median()
    unified_df['cost_for_two'] = unified_df['cost_for_two'].fillna(city_cost_medians).fillna(global_cost_median)

    # Log cost
    unified_df['cost_log'] = np.log1p(unified_df['cost_for_two'].clip(lower=0))

    # Price buckets per city
    unified_df['price_bucket'] = unified_df.groupby('city')['cost_for_two'].transform(
        lambda x: pd.qcut(x, q=5, labels=False, duplicates='drop') if len(x) >= 5 else 0
    )

    print(f"\nUnified Dataset Created Successfully! Total Rows: {len(unified_df)}")
    print("\nCity-wise Breakdown:")
    print(unified_df['city'].value_counts())
    print("\nOverall Target Class Balance:")
    print(unified_df['success'].value_counts(normalize=True))

    unified_df.to_csv(output_csv, index=False)
    print(f"\nSaved clean unified dataset to: {output_csv}")

if __name__ == '__main__':
    main()
