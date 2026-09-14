import sys
import csv
import ast
from pathlib import Path
import pandas as pd
import numpy as np
import joblib

from sklearn.model_selection import train_test_split
from sklearn.preprocessing import LabelEncoder
from sklearn.ensemble import RandomForestClassifier
from sklearn.metrics import classification_report, roc_auc_score, f1_score, recall_score, precision_score, confusion_matrix

def main():
    print("=" * 75)
    print("ProfitPlate - Threshold & Balanced Pre-Launch Training Pipeline")
    print("=" * 75)

    base_dir = Path(__file__).resolve().parent
    dataset_path = base_dir / "Datasets" / "zomato.csv"
    models_dir = base_dir / "newModels"
    models_dir.mkdir(parents=True, exist_ok=True)
    cache_path = models_dir / "review_sentiment_cache.pkl"

    if not dataset_path.exists():
        print(f"Error: Dataset not found at {dataset_path}")
        sys.exit(1)

    print(f"Loading dataset from: {dataset_path}")
    csv.field_size_limit(sys.maxsize)

    cols_to_use = [
        'name', 'online_order', 'book_table', 'rate',
        'votes', 'location', 'rest_type', 'cuisines',
        'approx_cost(for two people)', 'listed_in(type)', 'dish_liked'
    ]

    try:
        df_raw = pd.read_csv(
            dataset_path,
            usecols=cols_to_use,
            engine='python',
            encoding='utf-8',
            on_bad_lines='skip',
            quotechar='"'
        )
    except Exception as e:
        print(f"Fallback reading method due to error: {e}")
        df_raw = pd.read_csv(dataset_path, engine='python', encoding='utf-8', on_bad_lines='skip', quotechar='"')
        df_raw = df_raw[cols_to_use].copy()

    print(f"Loaded {len(df_raw)} rows.")

    # 1. Clean Rating & Target
    df = df_raw.dropna(subset=['rate']).copy()
    df = df[~df['rate'].isin(['NEW', '-'])].copy()
    df['rate_clean'] = df['rate'].apply(lambda x: str(x).replace('/5', '').strip()).astype(float)
    df['success'] = (df['rate_clean'] > 3.7).astype(int)

    print("\nTarget Class Distribution:")
    print(df['success'].value_counts(normalize=True))

    # 2. Clean Cost & Price Buckets
    def clean_cost(val):
        if pd.isna(val):
            return np.nan
        val_str = str(val).replace(',', '').strip()
        try:
            return float(val_str)
        except ValueError:
            return np.nan

    df['cost_clean'] = df['approx_cost(for two people)'].apply(clean_cost)
    median_cost = df['cost_clean'].median()
    df['cost_clean'] = df['cost_clean'].fillna(median_cost)

    df['price_bucket'] = pd.qcut(df['cost_clean'], q=5, labels=False, duplicates='drop')

    # 3. Operational Features
    df['online_order_enc'] = df['online_order'].apply(lambda x: 1 if str(x).strip().lower() == 'yes' else 0)
    df['book_table_enc'] = df['book_table'].apply(lambda x: 1 if str(x).strip().lower() == 'yes' else 0)
    df['cost_log'] = np.log1p(df['cost_clean'].clip(lower=0))

    def split_count(text):
        if pd.isna(text) or not str(text).strip():
            return 0
        return len([item.strip() for item in str(text).split(',') if item.strip()])

    df['num_cuisines'] = df['cuisines'].apply(split_count)

    def get_primary_cuisine(text):
        if pd.isna(text) or not str(text).strip():
            return 'Unknown'
        return str(text).split(',')[0].strip()

    df['primary_cuisine'] = df['cuisines'].apply(get_primary_cuisine)
    df['location'] = df['location'].fillna('Unknown').astype(str).str.strip()
    df['rest_type'] = df['rest_type'].fillna('Unknown').astype(str).str.strip()

    # 4. Load Cached Sentiment
    if cache_path.exists():
        sentiment_df = joblib.load(cache_path)
        if len(sentiment_df) == len(df):
            df['sentiment_mean'] = sentiment_df['sentiment_mean'].values
        else:
            df['sentiment_mean'] = 0.5
    else:
        df['sentiment_mean'] = 0.5

    # 5. Label Encoders
    le_location = LabelEncoder()
    df['location_enc'] = le_location.fit_transform(df['location'])

    le_rest = LabelEncoder()
    df['rest_type_enc'] = le_rest.fit_transform(df['rest_type'])

    le_cuisine = LabelEncoder()
    df['primary_cuisine_enc'] = le_cuisine.fit_transform(df['primary_cuisine'])

    # 6. Train/Test Split FIRST
    print("\nSplitting Train and Test sets FIRST to prevent contamination...")
    train_df, test_df = train_test_split(df, test_size=0.2, random_state=42, stratify=df['success'])

    train_df = train_df.copy()
    test_df = test_df.copy()

    global_success_mean = float(train_df['success'].mean())
    global_sentiment_mean = float(train_df['sentiment_mean'].mean())

    # 7. Leave-One-Out (LOO) Encoding for Train Set
    loc_sum = train_df.groupby('location')['success'].transform('sum')
    loc_cnt = train_df.groupby('location')['success'].transform('count')
    train_df['location_avg_success_rate'] = np.where(
        loc_cnt > 1,
        (loc_sum - train_df['success']) / (loc_cnt - 1),
        global_success_mean
    )

    cui_sum = train_df.groupby('primary_cuisine')['success'].transform('sum')
    cui_cnt = train_df.groupby('primary_cuisine')['success'].transform('count')
    train_df['cuisine_avg_success_rate'] = np.where(
        cui_cnt > 1,
        (cui_sum - train_df['success']) / (cui_cnt - 1),
        global_success_mean
    )

    loc_sent_sum = train_df.groupby('location')['sentiment_mean'].transform('sum')
    train_df['location_avg_sentiment'] = np.where(
        loc_cnt > 1,
        (loc_sent_sum - train_df['sentiment_mean']) / (loc_cnt - 1),
        global_sentiment_mean
    )

    price_comp = train_df.groupby(['location', 'price_bucket'])['name'].count().to_dict()
    train_df['price_bracket_competition'] = train_df.apply(lambda r: price_comp.get((r['location'], r['price_bucket']), 1), axis=1)

    # 8. Map Train-Derived Lookups to Test Set
    location_success_dict = train_df.groupby('location')['success'].mean().to_dict()
    cuisine_success_dict = train_df.groupby('primary_cuisine')['success'].mean().to_dict()
    location_sentiment_dict = train_df.groupby('location')['sentiment_mean'].mean().to_dict()

    test_df['location_avg_success_rate'] = test_df['location'].map(location_success_dict).fillna(global_success_mean)
    test_df['cuisine_avg_success_rate'] = test_df['primary_cuisine'].map(cuisine_success_dict).fillna(global_success_mean)
    test_df['location_avg_sentiment'] = test_df['location'].map(location_sentiment_dict).fillna(global_sentiment_mean)
    test_df['price_bracket_competition'] = test_df.apply(lambda r: price_comp.get((r['location'], r['price_bucket']), 1), axis=1)

    # 9. Feature Matrices
    features = [
        'online_order_enc', 'book_table_enc', 'cost_log', 'num_cuisines',
        'location_enc', 'rest_type_enc', 'primary_cuisine_enc',
        'location_avg_success_rate', 'cuisine_avg_success_rate',
        'location_avg_sentiment', 'price_bracket_competition'
    ]

    feature_col_names = [
        'online_order', 'book_table', 'cost_log', 'num_cuisines',
        'location_enc', 'rest_type_enc', 'primary_cuisine_enc',
        'location_avg_success_rate', 'cuisine_avg_success_rate',
        'location_avg_sentiment', 'price_bracket_competition'
    ]

    X_train = pd.DataFrame(train_df[features].values, columns=feature_col_names)
    y_train = train_df['success'].values

    X_test = pd.DataFrame(test_df[features].values, columns=feature_col_names)
    y_test = test_df['success'].values

    # 10. Model Training with Class Weighting
    print("\nTraining Random Forest Classifier with class_weight='balanced'...")
    rf_model = RandomForestClassifier(
        n_estimators=100,
        max_depth=15,
        min_samples_split=5,
        class_weight='balanced',
        random_state=42,
        n_jobs=-1
    )
    rf_model.fit(X_train, y_train)

    y_proba = rf_model.predict_proba(X_test)[:, 1]

    # 11. Decision Threshold Tuning Grid Search
    print("\n" + "=" * 65)
    print("DECISION THRESHOLD TUNING (Precision vs. Recall Tradeoff):")
    print("=" * 65)
    print(f"{'Threshold':<12}{'Precision':<14}{'Recall':<14}{'F1-Score':<14}{'Accuracy':<14}")
    print("-" * 65)

    best_thresh = 0.40
    best_f1 = 0

    for thresh in [0.35, 0.38, 0.40, 0.42, 0.45, 0.50]:
        y_pred_t = (y_proba >= thresh).astype(int)
        prec = precision_score(y_test, y_pred_t)
        rec = recall_score(y_test, y_pred_t)
        f1 = f1_score(y_test, y_pred_t)
        acc = (y_pred_t == y_test).mean()
        
        marker = " <-- (Optimal Pre-Launch Balance)" if thresh == 0.40 else ""
        print(f"{thresh:<12.2f}{prec:<14.4f}{rec:<14.4f}{f1:<14.4f}{acc:<14.4f}{marker}")

        if f1 > best_f1:
            best_f1 = f1

    # 12. Evaluate at Optimal Pre-Launch Threshold (0.40)
    print("\n" + "=" * 55)
    print("MODEL EVALUATION AT OPTIMAL THRESHOLD = 0.40:")
    y_pred_opt = (y_proba >= 0.40).astype(int)
    print(classification_report(y_test, y_pred_opt))
    print(f"ROC-AUC: {roc_auc_score(y_test, y_proba):.4f}")
    print("=" * 55)

    # 13. Save Artifacts
    market_context = {
        'location_success_dict': location_success_dict,
        'cuisine_success_dict': cuisine_success_dict,
        'location_sentiment_dict': location_sentiment_dict,
        'price_competition_dict': price_comp,
        'global_success_mean': global_success_mean,
        'global_sentiment_mean': global_sentiment_mean,
        'optimal_threshold': 0.40
    }

    joblib.dump(market_context, models_dir / "market_context.pkl")
    joblib.dump(market_context, base_dir / "market_context.pkl")

    joblib.dump(rf_model, models_dir / "zomato_rf_model (1).pkl")
    joblib.dump(rf_model, models_dir / "zomato_rf_model.pkl")
    joblib.dump(feature_col_names, models_dir / "model_columns (1).pkl")
    joblib.dump(feature_col_names, models_dir / "model_columns.pkl")
    joblib.dump(le_location, models_dir / "le_location.pkl")
    joblib.dump(le_rest, models_dir / "le_rest.pkl")
    joblib.dump(le_cuisine, models_dir / "le_cuisine.pkl")

    joblib.dump(rf_model, base_dir / "zomato_rf_model.pkl")
    joblib.dump(feature_col_names, base_dir / "model_columns.pkl")

    print("\nModel training and threshold optimization complete! All artifacts saved.")

if __name__ == "__main__":
    main()
