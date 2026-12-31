
import pandas as pd

df = pd.read_csv("Dataset/Code_Dataset.csv")

# Check code length
df["CODE_LENGTH"] = df["CODE"].astype(str).str.len()

print("Average code length by label:")
print(df.groupby("LABEL")["CODE_LENGTH"].mean())

# Check duplicate code samples
print("\nDuplicate code samples:",
      df["CODE"].duplicated().sum())

# Display 3 random samples from each class
for label in [0, 1]:

    print(f"\n========== LABEL {label} ==========")

    samples = df[df["LABEL"] == label].sample(
        n=3, random_state=42
    )

    for index, row in samples.iterrows():
        print("\nCode:")
        print(row["CODE"])
        print("-" * 50)
