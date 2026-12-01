"""Evaluate the bundled artifacts on the original synthetic holdout split."""
from pathlib import Path

import joblib
import pandas as pd
from sklearn.model_selection import train_test_split

from train import evaluate


def main():
    directory = Path(__file__).resolve().parent
    for artifact, dataset in [("validator", "reports_simulated"), ("priority", "priority_simulated")]:
        rows = pd.read_csv(directory / f"{dataset}.csv")
        features = rows.description if artifact == "validator" else rows.drop(columns="label")
        _, test_features, _, test_labels = train_test_split(
            features, rows.label, test_size=0.2, stratify=rows.label, random_state=42
        )
        model = joblib.load(directory / f"{artifact}.joblib")
        evaluate(artifact, model, test_features, test_labels)


if __name__ == "__main__":
    main()
