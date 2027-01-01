# CodeQuest AI Code Checker

The checker estimates how much a contest submission looks like the AI-written code in our dataset. It flags or blocks high scores, and admin or company can overrule it.

> **Important:** the score is not proof of cheating. Read [Limitations](#limitations) before acting on it.

## Contents

1. [The big picture](#the-big-picture)
2. [Files](#files)
3. [The dataset](#the-dataset)
4. [How the model works](#how-the-model-works)
5. [From score to decision](#from-score-to-decision)
6. [Database](#database)
7. [API](#api)
8. [Using the pages](#using-the-pages)
9. [Setup and retraining](#setup-and-retraining)
10. [Limitations](#limitations)
11. [Troubleshooting](#troubleshooting)

## The big picture

There are two separate stages.

**Training (Python, run by you, only when the data changes)**

```
Code_Dataset.csv  ->  train_model.py  ->  model.json
```

**Checking (Node, automatic on every contest submission)**

```
Student submits code
        |
aiDetector.js scores it with model.json
        |
score saved in submission_review (50+ flagged, 80+ blocked)
        |
code is judged (accepted, wrong answer, ...)
        |
contest score refreshed, ignoring blocked submissions
```

The server does not need Python, and the code is not sent to any outside AI service.

## Files

| File | Job |
|---|---|
| `AI-Detector/Dataset/Code_Dataset.csv` | Training data |
| `AI-Detector/train_model.py` | Trains the model and exports it |
| `Backend/src/ai/model.json` | The trained model |
| `Backend/src/ai/aiDetector.js` | Scores code and saves the result |
| `Backend/src/utils/judging.js` | Calls the checker before judging |
| `Backend/src/routes/contestSubmissions.js` | API for admin and company |
| `Backend/src/database/migrateAI.js` | Updates the database and checks old submissions |
| `Backend/src/database/init.js` | Table and view definitions |
| `Frontend/src/components/ContestSubmissions.jsx` | Submissions page |
| `Frontend/src/Student/Student_Components/contestShared.jsx` | Blocked message for students |

## The dataset

`Code_Dataset.csv` has three columns: `ID`, `CODE` and `LABEL`.

| LABEL | Meaning | Count |
|---|---|---|
| 0 | Written by a human | 500 |
| 1 | Written by AI | 500 |

The code is C++, which matches our C++ judge.

## How the model works

We use **TF-IDF on character patterns** plus **logistic regression**.

### Step 1: Clean the text

Windows line endings become normal ones, and any run of two or more whitespace characters becomes one space.

### Step 2: Cut the code into pieces

The code is cut into every piece of 3, 4 and 5 characters. For example, `cout<<` gives `cou`, `out`, `ut<`, `t<<`, `cout`, `out<`, `ut<<`, `cout<`, `out<<`.

Comments, variable names, spacing and `#include` lines all count. The model does not compile the code or understand its logic.

### Step 3: Weigh the pieces (TF-IDF)

The model keeps 8,000 pieces. Each one found in the code gets a value:

```
value = (1 + ln(times it appears)) * idf
```

`idf` is larger for pieces that are rare in the training data. The values are then scaled to length 1, so long programs do not win just for being long.

### Step 4: Logistic regression

Training gave each piece a weight. A positive weight points to AI, a negative weight to human.

```
z     = intercept + sum(value * weight)
score = 100 / (1 + e^(-z))
```

The result is a number from 0 to 100.

### What the model actually looks at

The strongest clues are mostly about **spacing and headers**:

| Points to human | Points to AI |
|---|---|
| `cout<<` (no spaces) | `cout << ` (with spaces) |
| pieces of `#include<` | |

The same small program scored like this:

| Style | Score |
|---|---|
| `cout << a + b << endl;` | 69.8% (flagged) |
| `cout<<a+b<<endl;` | 8.9% (passes) |

## From score to decision

| Score | Status | Counts in contest? |
|---|---|---|
| Below 50 | Counted | Yes |
| 50 to below 80 | Flagged | Yes |
| 80 and above | Blocked | No |

The limits are `FLAG_AT` and `BLOCK_AT` in `aiDetector.js`.

- **Blocked** submissions are left out of scores, standings, solve counts and job shortlisting.
- **Manual decisions win.** After an admin or company blocks or unblocks, the checker never changes that choice.
- **Practice submissions** are not checked.
- **If the check fails** with an error, it is logged and judging continues, so the submission counts.

## Database

Table `submission_review`, one row per checked submission:

| Column | Meaning |
|---|---|
| `submission_id` | The submission |
| `ai_score` | 0.00 to 100.00 |
| `is_flagged` | Score is 50 or more |
| `is_blocked` | Excluded from the contest |
| `manual_override` | A person made the block decision |
| `admin_id` | Admin who decided (empty for a company) |
| `reviewed_at` | Time of the review record |
| `reason` | Not used by the checker |

The view `counted_submission` is the `submission` table without blocked rows. Scoring queries read from this view.

## API

For companies, replace `/api/admin` with `/api/company`. Login is required.

| Method and path | Does |
|---|---|
| `GET /api/admin/contests/:id/submissions` | Lists submissions |
| `GET /api/admin/contests/:id/submissions/:sid` | Returns one submission with its code |
| `POST /api/admin/contests/:id/submissions/:sid/block` | Body `{"blocked": true}` or `{"blocked": false}` |

Admin sees admin contests only (not job contests). A company sees only its own contests.

## Using the pages

**Admin or company**

1. Open **Contests**.
2. Click **Submissions** on a live or ended contest.
3. Filter by problem if needed.
4. Click a row to read the code.
5. Click **Block** or **Unblock**.

A dash in the AI column means the submission has no score.

**Student:** a blocked submission shows the score and says it is not counted, pending review.

## Setup and retraining

First setup, from `Backend`:

```
npm run init-db
npm run migrate-ai
```

`migrate-ai` also scores old contest submissions, which can change past standings.

To retrain, from the project root:

```
pip install pandas scikit-learn
python AI-Detector/train_model.py
cd Backend
npm run migrate-ai
```

Restart the backend so it loads the new `model.json`. The last command re-scores submissions but keeps manual decisions.

If you change the text processing or piece sizes in `train_model.py`, make the same change in `aiDetector.js`.

## Limitations

- **The 100% cross-validation accuracy is misleading.** Our human and AI samples have very different styles, and the test uses the same kind of data. Real accuracy is unknown and should be expected to be much lower.
- **False positives happen.** A neat, simple program written for testing scored about 98%.
- **Easy to avoid.** Changing spacing or headers can lower the score a lot.
- **C++ only.**
- **This is not plagiarism detection.** It does not compare students with each other.
- **Finished job shortlists** are not recalculated after an unblock.

### How to improve it

1. Add human code from many different people and styles.
2. Add AI code generated in contest style, from several AI tools.
3. Keep some authors and problems only for testing.
4. Measure how often honest code is wrongly blocked, then choose the limits.

### Fair use in contests

Tell students beforehand that submissions are checked, read the code before making an important decision, and give them a way to appeal.

## Troubleshooting

| Problem | Fix |
|---|---|
| `Cannot find module './model.json'` | Put `model.json` in `Backend/src/ai/` |
| `counted_submission` doesn't exist | Run `npm run migrate-ai` |
| Unknown column `is_blocked` | Run `npm run migrate-ai` |
| No **Submissions** button | It shows only for live or ended contests |
| Scores did not change after retraining | Restart the backend, then run `migrate-ai` |