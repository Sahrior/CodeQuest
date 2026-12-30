import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentNav from "../Student_Components/StudentNav";
import { Avatar, Empty } from "../Student_Components/shared";
import { studentRequest } from "../Student_Components/contestShared";

const cols = "grid grid-cols-[4rem_minmax(0,1fr)_5rem] items-center gap-3 px-4 sm:grid-cols-[5rem_minmax(0,1fr)_7rem_6rem]";
const placeColor = { 1: "text-amber-500", 2: "text-stone-400", 3: "text-orange-700" };

function Row({ s, isMe, className = "" }) {
  return (
    <li className={className}>
      <Link to={`/student/profile/${s.student_id}`} className={`${cols} py-3 text-stone-900 no-underline`}>
        <span className={`text-center font-semibold tabular-nums ${placeColor[s.place] || "text-stone-600"}`}>{s.place}</span>
        <span className="flex min-w-0 items-center gap-3">
          <Avatar name={s.name} src={s.profile_pic_url} size={36} />
          <span className="truncate font-medium">{s.name}</span>
          {isMe && <span className="rounded-full bg-orange-100 px-2 py-0.5 text-xs font-semibold text-orange-700">You</span>}
        </span>
        <span className="hidden text-right text-sm tabular-nums text-stone-500 sm:block">{s.solved}</span>
        <span className="text-right font-semibold tabular-nums">{s.contest_rating}</span>
      </Link>
    </li>
  );
}

export default function LeaderboardPage() {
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

  const leaders = data?.leaders || [];
  const me = data?.me;

  return (
    <div className="min-h-screen bg-white text-stone-900">
      <StudentNav />

      <main className="mx-auto max-w-4xl px-4 py-8">
        <h1 className="m-0 text-2xl font-semibold">Global ranking</h1>
        <p className="m-0 mt-1 text-sm text-stone-500">Top 10 public profiles by contest rating</p>

        {error && <div className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700">{error}</div>}
        {!data && !error && <Empty>Loading rankings...</Empty>}
        {data && leaders.length === 0 && <Empty>No ranked students yet.</Empty>}

        {leaders.length > 0 && (
          <div className="mt-6">
            <div className={`${cols} border-0 border-b border-solid border-stone-200 pb-2 text-xs font-medium text-stone-500`}>
              <span className="text-center">Ranking</span>
              <span>Name</span>
              <span className="hidden text-right sm:block">Solved</span>
              <span className="text-right">Rating</span>
            </div>

            {me && (
              <ul className="m-0 mt-2 list-none p-0">
                <Row s={me} isMe className="rounded-lg bg-orange-50" />
              </ul>
            )}

            <ul className="m-0 mt-2 list-none p-0">
              {leaders.map((s) => (
                <Row key={s.student_id} s={s} isMe={s.student_id === me?.student_id} className="rounded-lg odd:bg-stone-50 hover:!bg-orange-50" />
              ))}
            </ul>
          </div>
        )}
      </main>
    </div>
  );
}
