import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { studentRequest } from "../Student_Components/contestShared";
import { Avatar } from "../Student_Components/shared";

const placeColor = { 1: "bg-orange-600 text-white", 2: "bg-orange-300 text-orange-950", 3: "bg-orange-100 text-orange-800" };

function Row({ student, isMe }) {
  return (
    <li className={`flex items-center gap-2.5 rounded-lg px-2 py-1.5 ${isMe ? "bg-orange-50" : ""}`}>
      <span className={`flex h-6 min-w-6 shrink-0 items-center justify-center rounded-full px-1 text-xs font-semibold ${placeColor[student.place] || "text-stone-500"}`}>
        {student.place}
      </span>
      <Avatar name={student.name} src={student.profile_pic_url} size={32} />
      <span className="min-w-0 flex-1">
        <span className="block truncate text-sm font-medium">
          {student.name}
          {isMe && " (you)"}
        </span>
        <span className="block truncate text-xs text-stone-500">{student.solved} solved</span>
      </span>
      <span className="text-sm font-semibold tabular-nums text-orange-600">{student.contest_rating}</span>
    </li>
  );
}

export default function Leaderboard() {
  const navigate = useNavigate();
  const [data, setData] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    studentRequest(navigate, "/leaderboard")
      .then((d) => !cancelled && setData(d))
      .catch((err) => !cancelled && setError(err.message));
    return () => {
      cancelled = true;
    };
  }, [navigate]);

  const me = data?.me;
  const inTop = me && data.leaders.some((s) => s.student_id === me.student_id);

  return (
    <section className="rounded-xl border border-stone-200 bg-white p-4">
      <h2 className="m-0 text-sm font-semibold">Leaderboard</h2>

      {error && <p className="m-0 mt-2 text-xs text-red-700">Couldn’t load the leaderboard: {error}</p>}
      {!data && !error && <p className="m-0 mt-2 text-xs text-stone-500">Loading rankings...</p>}
      {data && data.leaders.length === 0 && <p className="m-0 mt-2 text-xs text-stone-500">No ranked students yet.</p>}

      {data && data.leaders.length > 0 && (
        <ol className="m-0 mt-3 list-none space-y-1 p-0">
          {data.leaders.map((s) => (
            <Row key={s.student_id} student={s} isMe={s.student_id === me?.student_id} />
          ))}
        </ol>
      )}

      {me && !inTop && (
        <ul className="m-0 mt-2 list-none border-t border-stone-100 p-0 pt-2">
          <Row student={me} isMe />
        </ul>
      )}
    </section>
  );
}