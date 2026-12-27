import { useEffect, useRef, useState } from "react";
import { useNavigate, useSearchParams } from "react-router-dom";
import { API_URL } from "../../api";

const post = async (path, body) => {
  const res = await fetch(`${API_URL}/api/student/skill-test${path}`, {
    method: "POST",
    keepalive: true,
    headers: { "Content-Type": "application/json", Authorization: `Bearer ${localStorage.getItem("token")}` },
    body: JSON.stringify(body || {}),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || "Something went wrong");
  return data;
};

const btn = "cursor-pointer rounded-lg border border-orange-500 bg-orange-500 px-4 py-2 text-sm font-semibold text-white hover:bg-orange-600 disabled:cursor-not-allowed disabled:opacity-60";

export default function SkillTest() {
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const topic = params.get("topic") || "";
  const category = params.get("category") || "";

  const [phase, setPhase] = useState("intro"); // intro | loading | taking | sending | done | ended
  const [test, setTest] = useState(null);
  const [answers, setAnswers] = useState([]);
  const [result, setResult] = useState(null);
  const [error, setError] = useState("");
  const open = useRef(null); // id of the running attempt
  const alive = useRef(true);

  const abort = () => {
    if (!open.current) return false;
    post(`/${open.current}/abort`).catch(() => {});
    open.current = null;
    return true;
  };

  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; };
  }, []);

  // switching tab, minimising, moving to another window or leaving the page ends the test
  useEffect(() => {
    if (phase !== "taking") return;
    const end = () => { if (abort()) setPhase("ended"); };
    const onHide = () => { if (document.hidden) end(); };
    document.addEventListener("visibilitychange", onHide);
    window.addEventListener("blur", end);
    window.addEventListener("pagehide", end);
    return () => {
      document.removeEventListener("visibilitychange", onHide);
      window.removeEventListener("blur", end);
      window.removeEventListener("pagehide", end);
    };
  }, [phase]);

  // end the attempt if the student navigates away inside the app
  useEffect(() => () => { abort(); }, []);

  const start = async () => {
    setPhase("loading");
    setError("");
    try {
      const data = await post("/start", { category, topic });
      if (!alive.current) return;
      open.current = data.attemptId;
      setTest(data);
      setAnswers(Array(data.questions.length).fill(null));
      setPhase("taking");
    } catch (err) {
      setError(err.message);
      setPhase("intro");
    }
  };

  const submit = async () => {
    const id = open.current;
    open.current = null;
    setPhase("sending");
    try {
      setResult(await post(`/${id}/submit`, { answers }));
      setPhase("done");
    } catch (err) {
      setError(err.message);
      setPhase("ended");
    }
  };

  const back = () => navigate("/student/edit-profile#skills");
  const left = answers.filter((a) => a === null).length;

  return (
    <div className="min-h-screen bg-orange-50 px-4 py-10">
      <div className="mx-auto max-w-2xl rounded-2xl border border-orange-100 bg-white p-6">
        <h1 className="text-2xl font-bold text-stone-900">{topic} test</h1>

        {(phase === "intro" || phase === "loading") && (
          <>
            <ul className="my-4 list-disc pl-5 text-sm leading-7 text-stone-600">
              <li>12 multiple choice questions. Score 70% or more to add {topic} to your profile.</li>
              <li>Switching tabs, minimising, clicking another window or leaving this page ends the test.</li>
            </ul>
            {error && <p className="mb-3 text-sm text-red-600">{error}</p>}
            <div className="flex gap-3">
              <button className={btn} disabled={phase === "loading"} onClick={start}>
                {phase === "loading" ? "Preparing questions..." : "Start test"}
              </button>
              <button className="cursor-pointer text-sm text-stone-500" onClick={back}>Back to profile</button>
            </div>
          </>
        )}

        {(phase === "taking" || phase === "sending") && (
          <div className="select-none" onCopy={(e) => e.preventDefault()} onContextMenu={(e) => e.preventDefault()}>
            {test.questions.map((q, i) => (
              <fieldset key={i} className="mt-6 border-0 p-0">
                <legend className="mb-2 whitespace-pre-wrap font-semibold text-stone-800">{i + 1}. {q.question}</legend>
                {q.options.map((option, j) => (
                  <label key={j} className={`mb-2 flex cursor-pointer gap-3 whitespace-pre-wrap rounded-lg border px-3 py-2 text-sm ${answers[i] === j ? "border-orange-500 bg-orange-50" : "border-stone-200"}`}>
                    <input type="radio" name={`q${i}`} checked={answers[i] === j} onChange={() => setAnswers(answers.map((a, k) => (k === i ? j : a)))} />
                    {option}
                  </label>
                ))}
              </fieldset>
            ))}
            <button className={`${btn} mt-4`} disabled={left > 0 || phase === "sending"} onClick={submit}>
              {left > 0 ? `${left} unanswered` : "Submit test"}
            </button>
          </div>
        )}

        {(phase === "done" || phase === "ended") && (
          <div className="mt-4">
            <p className="text-stone-700">
              {phase === "ended"
                ? error || "The test ended because you left the test window. Nothing was added."
                : `You scored ${result.score}/${result.total}. ${result.passed ? `${topic} is now on your profile.` : "You need 70% to add it."}`}
            </p>
            <button className={`${btn} mt-4`} onClick={back}>Back to profile</button>
          </div>
        )}
      </div>
    </div>
  );
}