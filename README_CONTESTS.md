# How Contests Work

Admins create contests and problems. Students compete in them. When a contest ends, its problems move to Practice. Every submission is judged by Judge0.

## The big picture

```
Admin creates contest ──> Students register ──> Contest runs ──> Contest ends ──> Problems open in Practice
   (draft → published)      (before / during)    (live, judged)    (time or End)
```

## Contest lifecycle

A contest is always in one of four states.

| State | Meaning | Admin can | Students can |
|---|---|---|---|
| **Draft** | Saved but not published | Edit, delete | Nothing, they can't see it |
| **Upcoming** | Published, start time not reached | Edit, delete | See it, register |
| **Live** | Between start and end time | View stats, **End** it | Read problems, submit |
| **Ended** | End time passed, or admin pressed End | View stats | See results, practice the problems |

The state changes by itself with the clock. Nobody has to press a button to start or finish a contest. Only **End** is manual, and it stops a live contest immediately.

## Admin side

Admins work from **Contests** in the admin panel.

1. **Create Contest** opens one page with everything on it.
2. **Contest information:** name, start time, duration, and whether it is rated.
3. **Problems:** add up to 26. They are labelled A, B, C… automatically in the order shown.
4. **Problem editor:** for each problem, fill in:
   - title and tags
   - the statement (Markdown, with `$n$` for math, and a preview button)
   - input format and output format
   - constraints
   - points, difficulty rating, time limit and memory limit
   - an optional editorial, shown only after the contest
5. **Test cases:** each one is an input and an expected output. You can paste text or upload a `.txt` file.
   - **Sample** tests are shown to students in the statement, like Codeforces examples, with an optional note.
   - All other tests are **hidden**. They are only used for judging.
6. **Save Draft** keeps your work without publishing. **Publish Contest** makes it visible to students. Publishing checks that every problem has a statement, input and output format, at least one sample, and no empty expected outputs.

Once a contest starts it can no longer be edited or deleted. This keeps the problems fair for everyone who is competing.

The contest list shows each contest's status, difficulty, participants and submissions. **View** and **Stats** open a summary with problem solve counts, verdicts and the top 10.

## Student side

### Compete

- Students see published contests grouped as **Live**, **Upcoming** and **Past**.
- They **register** for a contest before it starts or while it is live.
- Before the start, only the contest details and a countdown are visible. The problems are hidden.
- While live, registered students can open the problems, submit, and watch the standings. Students who did not register cannot see the problems.
- Tags, difficulty rating and the editorial are hidden during the contest, so they don't give hints.

### Practice

- A problem appears in Practice as soon as every contest it belongs to has ended.
- Students can search by name, filter by tag, and filter by solved or unsolved.
- In Practice the tags, rating and editorial are visible again.
- Practice submissions never change a contest's standings.

### Solving a problem

The problem page looks like Codeforces: statement, input, output, constraints and examples on the left. On the right are a language picker, a code editor and the submit button. Code is saved in the browser as you type, per problem and language, so a refresh doesn't lose it.

## How judging works

1. The student presses **Submit**. The server saves the submission as *pending* and answers right away.
2. In the background, the server sends the code and every test case to **Judge0**.
3. Tests run with the problem's time and memory limits. Sample tests run first, so tests 1, 2… are the examples.
4. The page checks for the result every second and shows the verdict as soon as it is ready.

**Output checking** compares the program's output with the expected output token by token. Extra spaces, blank lines and a missing final newline do not matter.

Judging stops at the first failed test.

| Verdict | Meaning |
|---|---|
| Accepted | Every test passed |
| Wrong answer | A test gave a different output. Shows which test failed |
| Time limit exceeded | Too slow on a test |
| Memory limit exceeded | Used too much memory |
| Runtime error | The program crashed. The error text is shown |
| Compilation error | The code didn't compile. The compiler message is shown |
| Judge error | Judge0 was unreachable. This is a server problem, so the student can try again |

For a failed **sample** test, the student sees the input, the expected output and their own output. For a failed **hidden** test, they only see the test number. Hidden test data is never sent to the browser.

If the server restarts while submissions are waiting, it judges them again when it comes back.

### Judging engines

The engine is chosen with `JUDGE_ENGINE` in `Backend/.env`.

| Engine | Languages | Use it for |
|---|---|---|
| `judge0` | C++, C, Python, Java (class must be named `Main`), JavaScript | The real website. Needs Judge0 running |
| `local` | Basic C++ only | Demos and presentations. Needs nothing installed |

The `local` engine runs the same small C++ interpreter as the game part. It understands `int`, `long`, `double`, `float`, `bool` and `string`, `cin` and `cout`, `if`/`else`, `for`, `while`, `break`, `continue`, and `min`, `max` and `abs`. It has no functions, vectors, arrays or `char`. It also is not a sandbox, so never use it for untrusted users on a public site. Keep test inputs small, because a program that runs more than about 3 million steps counts as "time limit exceeded".

## Scoring and standings

- Each problem has a number of **points**.
- A student's score is the sum of the points of the problems they solved, and each problem counts once however many times it is solved.
- Standings are ranked by score, and ties go to whoever reached that score first.
- Only submissions made while the contest is live count. A submission to a contest problem after the contest ends is treated as a practice submission.

## Rules that keep it fair

- Drafts are invisible to students.
- Problems are hidden until the contest starts and only for registered students.
- A problem still in a running contest cannot be opened through Practice.
- Hidden test cases never leave the server.
- Students can only see their own submissions and code.
- A student can have at most 3 submissions waiting to be judged at the same time.
- Code is limited to 64 KB.
- Contests that are live or ended cannot be deleted, so Practice always keeps its problems.

## Not included yet

- Rating changes after a rated contest
- Penalty time for wrong attempts in the standings
- Special checkers for problems with more than one valid answer
- A "run with custom input" button