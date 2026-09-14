import pandas as pd
import numpy as np
import joblib
from pathlib import Path

def compute_tree_contributions(rf_model, X_df):
    n_samples = X_df.shape[0]
    n_feats = X_df.shape[1]
    contributions = np.zeros((n_samples, n_feats))
    n_trees = len(rf_model.estimators_)
    X_mat = X_df.values
    for tree in rf_model.estimators_:
        t = tree.tree_
        node_indicator = tree.decision_path(X_mat)
        values = t.value[:, 0, :]
        probs = values[:, 1] / np.maximum(values.sum(axis=1), 1e-9)
        
        for sample_idx in range(n_samples):
            nodes = node_indicator.indices[node_indicator.indptr[sample_idx]:node_indicator.indptr[sample_idx+1]]
            for i in range(len(nodes) - 1):
                curr_node = nodes[i]
                next_node = nodes[i+1]
                feat = t.feature[curr_node]
                if feat >= 0:
                    diff = probs[next_node] - probs[curr_node]
                    contributions[sample_idx, feat] += diff / n_trees
    return contributions

def main():
    models_dir = Path('newModels')
    model = joblib.load(models_dir / 'zomato_rf_model.pkl')
    feature_columns = joblib.load(models_dir / 'model_columns.pkl')
    market_context = joblib.load(models_dir / 'market_context.pkl')

    le_city = joblib.load(models_dir / 'le_city.pkl')
    le_location = joblib.load(models_dir / 'le_location.pkl')
    le_cuisine = joblib.load(models_dir / 'le_cuisine.pkl')
    le_rest = joblib.load(models_dir / 'le_rest.pkl')

    global_mean = market_context['global_mean']
    city_means = market_context['city_means']
    loc_lookup = market_context['location_lookup']
    cuisine_lookup = market_context['cuisine_lookup']
    comp_lookup = market_context['competition_lookup']

    row_mumbai = {
        'city_enc': le_city.transform(['Mumbai'])[0],
        'location_enc': le_location.transform(['BORIVALI WEST'])[0],
        'primary_cuisine_enc': le_cuisine.transform(['North Indian'])[0],
        'rest_type_enc': le_rest.transform(['Standard'])[0],
        'cost_log': np.log1p(600),
        'num_cuisines': 1,
        'book_table_yes': 1,
        'book_table_known': 1,
        'online_order_yes': 1,
        'online_order_known': 1,
        'is_pure_veg': 0,
        'location_avg_success_rate': loc_lookup.get(('Mumbai', 'BORIVALI WEST'), city_means.get('Mumbai', global_mean)),
        'cuisine_avg_success_rate': cuisine_lookup.get(('Mumbai', 'North Indian'), city_means.get('Mumbai', global_mean)),
        'price_bracket_competition': comp_lookup.get(('Mumbai', 'BORIVALI WEST', 2), 0)
    }

    row_blr = {
        'city_enc': le_city.transform(['Bangalore'])[0],
        'location_enc': le_location.transform(['Indiranagar'])[0],
        'primary_cuisine_enc': le_cuisine.transform(['Italian'])[0],
        'rest_type_enc': le_rest.transform(['Casual Dining'])[0],
        'cost_log': np.log1p(800),
        'num_cuisines': 1,
        'book_table_yes': 1,
        'book_table_known': 1,
        'online_order_yes': 1,
        'online_order_known': 1,
        'is_pure_veg': 0,
        'location_avg_success_rate': loc_lookup.get(('Bangalore', 'Indiranagar'), city_means.get('Bangalore', global_mean)),
        'cuisine_avg_success_rate': cuisine_lookup.get(('Bangalore', 'Italian'), city_means.get('Bangalore', global_mean)),
        'price_bracket_competition': comp_lookup.get(('Bangalore', 'Indiranagar', 3), 0)
    }

    df_sample = pd.DataFrame([row_mumbai, row_blr])[feature_columns]
    contribs = compute_tree_contributions(model, df_sample)

    print("=" * 75)
    print("FEATURE CONTRIBUTIONS: MUMBAI (BORIVALI) VS BANGALORE (INDIRANAGAR)")
    print("=" * 75)
    print(f"Mumbai Prob: {model.predict_proba(df_sample.iloc[[0]])[0][1]:.4f} | Bangalore Prob: {model.predict_proba(df_sample.iloc[[1]])[0][1]:.4f}\n")

    print(f"{'Feature':28s} | {'Mumbai Contrib':14s} | {'Blr Contrib':14s} | {'Mumbai Input':14s} | {'Blr Input':14s}")
    print("-" * 90)
    for idx, col in enumerate(feature_columns):
        print(f"{col:28s} | {contribs[0, idx]:+14.4f} | {contribs[1, idx]:+14.4f} | {df_sample.iloc[0, idx]:14.4f} | {df_sample.iloc[1, idx]:14.4f}")

if __name__ == '__main__':
    main()
