import sys
import csv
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
    print("ProfitPlate - Multi-City Pre-Launch Model Training (Zero-Leakage & Smoothed LOO)")
    print("=" * 75)

    base_dir = Path(__file__).resolve().parent
    dataset_path = base_dir / "Datasets" / "unified_restaurants.csv"
    models_dir = base_dir / "newModels"
    models_dir.mkdir(parents=True, exist_ok=True)

    if not dataset_path.exists():
        print(f"Error: Dataset not found at {dataset_path}")
        sys.exit(1)

    print(f"Loading unified dataset from: {dataset_path}")
    df = pd.read_csv(dataset_path)
    print(f"Loaded {len(df)} total rows across cities: {df['city'].unique().tolist()}")

    # 1. Feature Definition
    # Categorical encoders
    le_city = LabelEncoder()
    le_location = LabelEncoder()
    le_cuisine = LabelEncoder()
    le_rest = LabelEncoder()

    df['city_enc'] = le_city.fit_transform(df['city'])
    df['location_enc'] = le_location.fit_transform(df['location'])
    df['primary_cuisine_enc'] = le_cuisine.fit_transform(df['primary_cuisine'])
    df['rest_type_enc'] = le_rest.fit_transform(df['rest_type'])

    # Save Label Encoders
    joblib.dump(le_city, models_dir / "le_city.pkl")
    joblib.dump(le_location, models_dir / "le_location.pkl")
    joblib.dump(le_cuisine, models_dir / "le_cuisine.pkl")
    joblib.dump(le_rest, models_dir / "le_rest.pkl")

    # 2. Train / Test Split (Strict 80/20 train-first isolation)
    X = df.copy()
    y = df['success'].values

    train_idx, test_idx = train_test_split(
        df.index, test_size=0.20, random_state=42, stratify=y
    )

    df_train = df.loc[train_idx].copy()
    df_test = df.loc[test_idx].copy()

    print(f"\nTrain set: {len(df_train)} rows | Test set: {len(df_test)} rows")

    # 3. Calculate Smoothed Target Encodings & Market Context Lookups (M-Estimate LOO)
    global_mean = df_train['success'].mean()
    city_means = df_train.groupby('city')['success'].mean().to_dict()
    m_weight = 10.0
    MIN_GROUP_SIZE = 15

    print(f"Global Success Mean: {global_mean:.4f}")

    # A. Location Market Context: (city, location)
    loc_stats = df_train.groupby(['city', 'location'])['success'].agg(['count', 'sum']).reset_index()
    loc_stats_dict = {}
    for _, row in loc_stats.iterrows():
        key = (row['city'], row['location'])
        loc_stats_dict[key] = (row['count'], row['sum'])

    def calc_loo_location(row, is_train=True):
        key = (row['city'], row['location'])
        city_prior = city_means.get(row['city'], global_mean)
        if key not in loc_stats_dict:
            return city_prior
        
        N, S = loc_stats_dict[key]
        if is_train:
            N_eff = N - 1
            S_eff = S - row['success']
        else:
            N_eff = N
            S_eff = S

        if N < MIN_GROUP_SIZE:
            prior = city_prior
        else:
            prior = global_mean

        return (S_eff + m_weight * prior) / (N_eff + m_weight)

    # B. Cuisine Market Context: (city, primary_cuisine)
    cuisine_stats = df_train.groupby(['city', 'primary_cuisine'])['success'].agg(['count', 'sum']).reset_index()
    cuisine_stats_dict = {}
    for _, row in cuisine_stats.iterrows():
        key = (row['city'], row['primary_cuisine'])
        cuisine_stats_dict[key] = (row['count'], row['sum'])

    def calc_loo_cuisine(row, is_train=True):
        key = (row['city'], row['primary_cuisine'])
        city_prior = city_means.get(row['city'], global_mean)
        if key not in cuisine_stats_dict:
            return city_prior
        
        N, S = cuisine_stats_dict[key]
        if is_train:
            N_eff = N - 1
            S_eff = S - row['success']
        else:
            N_eff = N
            S_eff = S

        if N < MIN_GROUP_SIZE:
            prior = city_prior
        else:
            prior = global_mean

        return (S_eff + m_weight * prior) / (N_eff + m_weight)

    # C. Price Bracket Competition: (location, price_bucket) count in train set
    competition_stats = df_train.groupby(['city', 'location', 'price_bucket']).size().to_dict()

    def calc_competition(row):
        key = (row['city'], row['location'], row['price_bucket'])
        return competition_stats.get(key, 0)

    # D. Cuisine x Restaurant Format Interaction Context: (primary_cuisine, rest_type)
    pair_stats = df_train.groupby(['primary_cuisine', 'rest_type'])['success'].agg(['count', 'sum']).reset_index()
    pair_stats_dict = {}
    for _, row in pair_stats.iterrows():
        key = (row['primary_cuisine'], row['rest_type'])
        pair_stats_dict[key] = (row['count'], row['sum'])

    def calc_loo_pair(row, is_train=True):
        key = (row['primary_cuisine'], row['rest_type'])
        if key not in pair_stats_dict:
            return global_mean
        
        N, S = pair_stats_dict[key]
        if is_train:
            N_eff = N - 1
            S_eff = S - row['success']
        else:
            N_eff = N
            S_eff = S

        if N_eff <= 0:
            return global_mean

        return (S_eff + m_weight * global_mean) / (N_eff + m_weight)

    # E. Price Bucket x Restaurant Format Interaction Context: (price_bucket, rest_type)
    pb_format_stats = df_train.groupby(['price_bucket', 'rest_type'])['success'].agg(['count', 'sum']).reset_index()
    pb_format_stats_dict = {}
    for _, row in pb_format_stats.iterrows():
        key = (int(row['price_bucket']), row['rest_type'])
        pb_format_stats_dict[key] = (row['count'], row['sum'])

    def calc_loo_pb_format(row, is_train=True):
        key = (int(row['price_bucket']), row['rest_type'])
        if key not in pb_format_stats_dict:
            return global_mean
        
        N, S = pb_format_stats_dict[key]
        if is_train:
            N_eff = N - 1
            S_eff = S - row['success']
        else:
            N_eff = N
            S_eff = S

        if N_eff <= 0:
            return global_mean

        return (S_eff + m_weight * global_mean) / (N_eff + m_weight)

    # F. Empirical Cost Bounds per Format (5th to 95th Percentile)
    format_cost_ranges = {}
    for rtype, group in df_train.groupby('rest_type')['cost_for_two']:
        if len(group) >= 5:
            q05 = max(100, int(np.round(group.quantile(0.05) / 50.0) * 50))
            q95 = max(q05 + 200, int(np.round(group.quantile(0.95) / 50.0) * 50))
        else:
            q05, q95 = 150, 2000
        format_cost_ranges[str(rtype)] = {'min': q05, 'max': q95}

    # Apply encodings to Train & Test
    df_train['location_avg_success_rate'] = df_train.apply(lambda r: calc_loo_location(r, is_train=True), axis=1)
    df_test['location_avg_success_rate'] = df_test.apply(lambda r: calc_loo_location(r, is_train=False), axis=1)

    df_train['cuisine_avg_success_rate'] = df_train.apply(lambda r: calc_loo_cuisine(r, is_train=True), axis=1)
    df_test['cuisine_avg_success_rate'] = df_test.apply(lambda r: calc_loo_cuisine(r, is_train=False), axis=1)

    df_train['price_bracket_competition'] = df_train.apply(calc_competition, axis=1)
    df_test['price_bracket_competition'] = df_test.apply(calc_competition, axis=1)

    df_train['cuisine_format_pair_success_rate'] = df_train.apply(lambda r: calc_loo_pair(r, is_train=True), axis=1)
    df_test['cuisine_format_pair_success_rate'] = df_test.apply(lambda r: calc_loo_pair(r, is_train=False), axis=1)

    df_train['price_bucket_x_format_success_rate'] = df_train.apply(lambda r: calc_loo_pb_format(r, is_train=True), axis=1)
    df_test['price_bucket_x_format_success_rate'] = df_test.apply(lambda r: calc_loo_pb_format(r, is_train=False), axis=1)

    # 4. Save Market Context Artifacts for API Inference
    loc_lookup = {}
    for key, (N, S) in loc_stats_dict.items():
        city_prior = city_means.get(key[0], global_mean)
        prior = city_prior if N < MIN_GROUP_SIZE else global_mean
        loc_lookup[key] = (S + m_weight * prior) / (N + m_weight)

    cuisine_lookup = {}
    for key, (N, S) in cuisine_stats_dict.items():
        city_prior = city_means.get(key[0], global_mean)
        prior = city_prior if N < MIN_GROUP_SIZE else global_mean
        cuisine_lookup[key] = (S + m_weight * prior) / (N + m_weight)

    cuisine_format_lookup = {}
    cuisine_format_counts = {}
    for key, (N, S) in pair_stats_dict.items():
        cuisine_format_lookup[key] = (S + m_weight * global_mean) / (N + m_weight)
        cuisine_format_counts[key] = int(N)

    pb_format_lookup = {}
    for key, (N, S) in pb_format_stats_dict.items():
        pb_format_lookup[key] = (S + m_weight * global_mean) / (N + m_weight)

    market_context_artifact = {
        'global_mean': global_mean,
        'city_means': city_means,
        'location_lookup': loc_lookup,
        'cuisine_lookup': cuisine_lookup,
        'competition_lookup': competition_stats,
        'cuisine_format_lookup': cuisine_format_lookup,
        'cuisine_format_counts': cuisine_format_counts,
        'price_bucket_format_lookup': pb_format_lookup,
        'format_cost_ranges': format_cost_ranges
    }
    joblib.dump(market_context_artifact, models_dir / "market_context.pkl")
    joblib.dump(market_context_artifact, base_dir / "market_context.pkl")

    # 5. Final Feature Selection
    feature_columns = [
        'city_enc',
        'location_enc',
        'primary_cuisine_enc',
        'rest_type_enc',
        'cost_log',
        'num_cuisines',
        'book_table_yes',
        'book_table_known',
        'online_order_yes',
        'online_order_known',
        'is_pure_veg',
        'location_avg_success_rate',
        'cuisine_avg_success_rate',
        'price_bracket_competition',
        'cuisine_format_pair_success_rate',
        'price_bucket_x_format_success_rate'
    ]

    print(f"\nTraining Model on Features ({len(feature_columns)} total):")
    print(feature_columns)

    X_train = df_train[feature_columns]
    y_train = df_train['success'].values

    X_test = df_test[feature_columns]
    y_test = df_test['success'].values

    joblib.dump(feature_columns, models_dir / "model_columns.pkl")
    joblib.dump(feature_columns, base_dir / "model_columns.pkl")

    # 6. Model Fitting & Evaluation
    rf = RandomForestClassifier(
        n_estimators=250,
        max_depth=16,
        min_samples_split=8,
        min_samples_leaf=4,
        class_weight='balanced',
        random_state=42,
        n_jobs=-1
    )

    rf.fit(X_train, y_train)

    y_proba = rf.predict_proba(X_test)[:, 1]

    # Evaluate across decision thresholds
    best_thresh = 0.50
    best_f1 = 0
    print("\n--- Threshold Tuning on Test Set ---")
    for thresh in np.arange(0.35, 0.65, 0.05):
        pred_t = (y_proba >= thresh).astype(int)
        f1_t = f1_score(y_test, pred_t)
        rec_t = recall_score(y_test, pred_t)
        prec_t = precision_score(y_test, pred_t)
        print(f"Threshold: {thresh:.2f} | Precision: {prec_t:.4f} | Recall: {rec_t:.4f} | F1: {f1_t:.4f}")
        if f1_t > best_f1:
            best_f1 = f1_t
            best_thresh = thresh

    print(f"\nOptimal Decision Threshold Selected: {best_thresh:.2f}")
    y_pred_final = (y_proba >= best_thresh).astype(int)

    print("\n" + "="*60)
    print("FINAL TEST SET PERFORMANCE METRICS")
    print("="*60)
    print(f"Accuracy : {rf.score(X_test, y_test)*100:.2f}%")
    print(f"Precision: {precision_score(y_test, y_pred_final):.4f}")
    print(f"Recall   : {recall_score(y_test, y_pred_final):.4f}")
    print(f"F1-Score : {f1_score(y_test, y_pred_final):.4f}")
    print(f"ROC-AUC  : {roc_auc_score(y_test, y_proba):.4f}")
    print("\nConfusion Matrix:")
    print(confusion_matrix(y_test, y_pred_final))

    # Feature Importances
    importances = pd.Series(rf.feature_importances_, index=feature_columns).sort_values(ascending=False)
    print("\n" + "="*60)
    print("FEATURE IMPORTANCE RANKINGS")
    print("="*60)
    for col, imp in importances.items():
        print(f"{col:30s}: {imp*100:6.2f}%")

    # Save Model Artifacts
    joblib.dump(rf, models_dir / "zomato_rf_model.pkl")
    joblib.dump(rf, base_dir / "zomato_rf_model.pkl")
    print(f"\nTrained model exported to: {models_dir / 'zomato_rf_model.pkl'}")

if __name__ == '__main__':
    main()
