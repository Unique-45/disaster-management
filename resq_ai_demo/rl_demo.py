"""SIMULATION ONLY: Q-learning picks which team to send. Run: python rl_demo.py"""
import random

import numpy as np

TRAVEL = [[2, 6, 9], [6, 2, 5], [9, 5, 2]]  # TRAVEL[team][zone], in time units
WEIGHT = [1, 2, 4]                           # low, medium, high severity
WAIT = 3                                     # action 3 = no team sent now


def run(policy, rng, q=None, eps=0.0, steps=200):
    busy = [0, 0, 0]
    zone, sev, total = rng.randrange(3), rng.randrange(3), 0.0
    for _ in range(steps):
        free = [t for t in range(3) if busy[t] == 0]
        state = (zone, sev, sum(1 << t for t in free))
        actions = free or [WAIT]
        if policy == "random":
            a = rng.choice(actions)
        elif policy == "nearest":
            a = min(actions, key=lambda t: TRAVEL[t][zone] if t != WAIT else 99)
        elif rng.random() < eps:
            a = rng.choice(actions)
        else:
            a = max(actions, key=lambda x: q[state][x])
        if a == WAIT:
            reward = -WEIGHT[sev] * 15
        else:
            reward = -WEIGHT[sev] * TRAVEL[a][zone]
            busy[a] = TRAVEL[a][zone] // 2 + 2
        total += reward
        busy = [max(0, b - 1) for b in busy]
        zone, sev = rng.randrange(3), rng.randrange(3)
        if eps > 0:  # learning
            nxt = (zone, sev, sum(1 << t for t in range(3) if busy[t] == 0))
            allowed = [t for t in range(3) if busy[t] == 0] or [WAIT]
            target = reward + 0.9 * max(q[nxt][x] for x in allowed)
            q[state][a] += 0.05 * (target - q[state][a])
    return total


def main():
    rng = random.Random(0)
    q = np.zeros((3, 3, 8, 4))
    for episode in range(5000):
        run("q", rng, q, eps=max(0.05, 1 - episode / 3000))
    print("SIMULATION: average score over 500 test runs (higher is better)")
    for name in ["random", "nearest", "q"]:
        scores = [run(name, random.Random(10_000 + i), q) for i in range(500)]
        print(f"{ {'random': 'Random', 'nearest': 'Nearest team', 'q': 'Q-learning'}[name]:<14}"
              f"{np.mean(scores):10.1f}")


if __name__ == "__main__":
    main()
