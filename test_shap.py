import joblib
import pandas as pd
import numpy as np

model = joblib.load('newModels/zomato_rf_model.pkl')
cols = joblib.load('newModels/model_columns.pkl')

df = pd.DataFrame(0, index=[0], columns=cols)
df['cuisine_avg_success_rate'] = 0.75
df['location_avg_success_rate'] = 0.65
df['cost_log'] = np.log1p(800)
df['book_table'] = 1
df['online_order'] = 1

def compute_tree_contributions(model, X):
    feature_contributions = np.zeros(X.shape[1])
    n_trees = len(model.estimators_)
    for tree in model.estimators_:
        t = tree.tree_
        node_indicator = tree.decision_path(X)
        node_index = node_indicator.indices
        
        values = t.value[:, 0, :]
        probs = values[:, 1] / values.sum(axis=1)
        
        for i in range(len(node_index) - 1):
            curr_node = node_index[i]
            next_node = node_index[i+1]
            feat = t.feature[curr_node]
            if feat >= 0:
                diff = probs[next_node] - probs[curr_node]
                feature_contributions[feat] += diff / n_trees
    return feature_contributions

contribs = compute_tree_contributions(model, df)
print("Model Prediction Probability:", model.predict_proba(df)[0, 1])
for col, c in zip(cols, contribs):
    print(f"  {col}: {c*100:+.2f}%")
