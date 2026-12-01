"""Train the two demo models on SIMULATED data. Run: python train.py"""
import random

import joblib
import pandas as pd
from sklearn.ensemble import RandomForestClassifier
from sklearn.feature_extraction.text import TfidfVectorizer
from sklearn.linear_model import LogisticRegression
from sklearn.metrics import classification_report, confusion_matrix
from sklearn.model_selection import train_test_split
from sklearn.pipeline import make_pipeline

random.seed(42)
CATEGORIES = ["FLOOD", "FIRE", "EARTHQUAKE", "ACCIDENT", "MEDICAL"]

EVENTS = ["water entering houses", "fire in a building", "wall collapsed after tremor",
          "two vehicles crashed", "person fainted and not breathing well",
          "road is flooded", "smoke coming from a shop", "building has big cracks",
          "bike accident with injury", "old man needs ambulance"]
PLACES = ["near the market", "behind the school", "at the bus stand", "in sector 4",
          "close to the bridge", "near the hospital gate"]
DETAILS = ["people are trapped", "please send help", "three people injured",
           "situation getting worse", "children are inside", ""]
FAKE = ["just testing the app", "haha this is a joke", "click this link to win money",
        "asdf qwerty zzz", "aliens landed", "ignore this report",
        "checking if the button works", "free recharge offer", "lol nothing happened",
        "dragon is attacking"]


def report_data(n=2000):
    rows = []
    for _ in range(n // 2):
        text = f"{random.choice(EVENTS)} {random.choice(PLACES)} {random.choice(DETAILS)}"
        rows.append((text.strip(), "likely_genuine"))
        fake = f"{random.choice(FAKE)} {random.choice(PLACES + ['', '', 'bro', 'ok'])}"
        rows.append((fake.strip(), "suspicious"))
    return pd.DataFrame(rows, columns=["description", "label"]).drop_duplicates()


def priority_data(n=3000):
    rows = []
    for _ in range(n):
        category = random.randrange(len(CATEGORIES))
        severity = random.randint(1, 4)
        people = random.randint(0, 20)
        competing = random.randint(0, 5)
        score = severity * 2 + people * 0.25 + (category in (1, 2)) + random.gauss(0, 0.8)
        label = "LOW" if score < 4.5 else "MEDIUM" if score < 7 else "HIGH" if score < 10 else "CRITICAL"
        rows.append((category, severity, people, competing, label))
    return pd.DataFrame(rows, columns=["category", "severity", "people", "competing", "label"])


def evaluate(name, model, X_test, y_test):
    pred = model.predict(X_test)
    print(f"\n===== {name} (SIMULATED DATA) =====")
    print(classification_report(y_test, pred, zero_division=0))
    print("Classes:", list(model.classes_))
    print("Confusion matrix (rows = true, columns = predicted):")
    print(confusion_matrix(y_test, pred, labels=model.classes_))


def main():
    df = report_data()
    df.to_csv("reports_simulated.csv", index=False)
    X_tr, X_te, y_tr, y_te = train_test_split(
        df.description, df.label, test_size=0.2, stratify=df.label, random_state=42)
    validator = make_pipeline(
        TfidfVectorizer(analyzer="char_wb", ngram_range=(3, 5)),
        LogisticRegression(max_iter=1000, class_weight="balanced", C=5))
    validator.fit(X_tr, y_tr)
    evaluate("Report Validation", validator, X_te, y_te)
    joblib.dump(validator, "validator.joblib")

    df = priority_data()
    df.to_csv("priority_simulated.csv", index=False)
    X = df.drop(columns="label")
    X_tr, X_te, y_tr, y_te = train_test_split(
        X, df.label, test_size=0.2, stratify=df.label, random_state=42)
    priority = RandomForestClassifier(n_estimators=150, max_depth=8, random_state=42)
    priority.fit(X_tr, y_tr)
    evaluate("Priority", priority, X_te, y_te)
    joblib.dump(priority, "priority.joblib")


if __name__ == "__main__":
    main()
