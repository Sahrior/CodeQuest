
import pandas as pd

df = pd.read_csv("Dataset/Code_Dataset.csv")

# Find identical code with conflicting labels
conflicts = df.groupby("CODE")["LABEL"].nunique()

conflicts = conflicts[conflicts > 1]

print("Identical code with conflicting labels:", len(conflicts))

# Count repeated code samples
print("Total repeated code rows:", df["CODE"].duplicated().sum())

# Display conflicting examples
if len(conflicts) > 0:
    print("\nConflicting code samples:")
    for code in conflicts.index[:3]:
        print("\nCode:", code)
        print(df[df["CODE"] == code][["ID", "LABEL"]])
