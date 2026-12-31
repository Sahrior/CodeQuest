import pandas as pd

df = pd.read_csv("Dataset/Code_Dataset.csv")

print("\nFirst 5 rows:")
print(df.head())

print("\nDataset Information:")
print(df.info())

print("\nTotal samples:", len(df))

print("\nLabel Distribution:")
print(df["LABEL"].value_counts())

print("\nMissing Values:")
print(df.isnull().sum())

print("\nDuplicate Rows:", df.duplicated().sum())