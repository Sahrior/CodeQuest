# Trains TF-IDF + logistic regression and exports it for Node.  Run: python train_model.py
import json
from pathlib import Path
import pandas as pd
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.model_selection import cross_val_score
from sklearn.pipeline import make_pipeline

HERE = Path(__file__).parent
df = pd.read_csv(HERE / "Dataset" / "Code_Dataset.csv").dropna()
code = df["CODE"].str.replace("\r\n", "\n")
vec = TfidfVectorizer(analyzer="char", ngram_range=(3, 5), min_df=2, max_features=8000,
                      sublinear_tf=True, lowercase=False)
model = LogisticRegression(C=5, max_iter=3000)
print("5-fold accuracy:", cross_val_score(make_pipeline(vec, model), code, df["LABEL"], cv=5).mean())
model.fit(vec.fit_transform(code), df["LABEL"])
features = {g: [round(float(vec.idf_[i]), 5), round(float(model.coef_[0][i]), 5)]
            for g, i in vec.vocabulary_.items()}
out = HERE.parent / "Backend" / "src" / "ai" / "model.json"
out.write_text(json.dumps({"intercept": float(model.intercept_[0]), "features": features}))
print("saved", out)