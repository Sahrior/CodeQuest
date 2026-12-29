import { useEffect, useRef, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import StudentNavbar from "../Student_Components/StudentNavbar";
import StudentNavbarPreminum from "../Student_Components/StudentNavbarPreminum";
import { Avatar, assetUrl, linkSmall } from "../Student_Components/shared";
import { formatDateTime, studentRequest } from "../Student_Components/contestShared";
import { API_URL } from "../../api";
import { closeSocket } from "../../socketclient";

const MAX_LENGTH = 2000;
const PREVIEW_LENGTH = 320;
const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"];
const MAX_IMAGE_BYTES = 3 * 1024 * 1024;

const REPORT_REASONS = [
  { key: "spam", label: "Spam or advertising" },
  { key: "harassment", label: "Harassment or bullying" },
  { key: "inappropriate", label: "Inappropriate or offensive content" },
  { key: "misinformation", label: "False or misleading information" },
  { key: "other", label: "Something else" },
];

const request = async (navigate, path, { method = "GET", body, json = false } = {}) => {
  let res;
  try {
    res = await fetch(`${API_URL}/api/posts${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${localStorage.getItem("token")}`,
        ...(json ? { "Content-Type": "application/json" } : {}),
      },
      body,
    });
  } catch {
    throw new Error("Cannot reach the server. Is the backend running?");
  }

  if (res.status === 401) {
    closeSocket();
    localStorage.removeItem("token");
    localStorage.removeItem("user");
    navigate("/login");
    throw new Error("Your session has expired. Please log in again");
  }

  const data = await res.json().catch(() => ({}));

  if (!res.ok) {
    throw new Error(
      data.message ||
        (res.status === 404
          ? "The server does not have the post routes yet. Update the backend files and restart it."
          : `Request failed (${res.status})`)
    );
  }

  return data;
};

const timeAgo = (value) => {
  const seconds = Math.floor((new Date() - new Date(value)) / 1000);
  if (seconds < 60) return "Just now";
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m ago`;
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return `${hours}h ago`;
  const days = Math.floor(hours / 24);
  if (days < 7) return `${days}d ago`;
  return new Date(value).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" });
};

const card = "rounded-xl border border-stone-200 bg-white";
const btnSolid =
  "inline-block cursor-pointer whitespace-nowrap rounded-full border border-orange-600 bg-orange-600 px-6 py-2 text-sm font-semibold text-white hover:bg-orange-700 disabled:cursor-not-allowed disabled:opacity-50";
const btnOutline =
  "inline-block cursor-pointer whitespace-nowrap rounded-full border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:border-orange-500 hover:text-orange-600 disabled:cursor-not-allowed disabled:opacity-60";
const btnQuiet =
  "cursor-pointer rounded-md border-0 bg-transparent px-2 py-1 text-xs font-medium text-stone-400 hover:bg-red-50 hover:text-red-600";

function HeartIcon({ filled }) {
  return (
    <svg className="h-5 w-5" viewBox="0 0 24 24" fill={filled ? "currentColor" : "none"} stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round">
      <path d="M20.84 4.61a5.5 5.5 0 0 0-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 0 0-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 0 0 0-7.78z" />
    </svg>
  );
}

function ReportDialog({ onCancel, onSubmit, submitting }) {
  const [reason, setReason] = useState("");

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && !submitting && onCancel();
    document.addEventListener("keydown", onKey);
    return () => document.removeEventListener("keydown", onKey);
  }, [onCancel, submitting]);

  return (
    <div className="fixed inset-0 z-50 grid place-items-center bg-stone-900/50 p-4" onMouseDown={(e) => e.target === e.currentTarget && !submitting && onCancel()}>
      <div role="dialog" aria-modal="true" aria-label="Report post" className="w-full max-w-sm rounded-xl bg-white p-6 shadow-2xl">
        <h2 className="m-0 text-base font-semibold text-stone-900">Report this post</h2>
        <p className="m-0 mt-1 text-sm text-stone-500">Why does this post break the community guidelines? Our team will review it.</p>

        <div className="mt-4 flex flex-col gap-2">
          {REPORT_REASONS.map((item) => (
            <label
              key={item.key}
              className={`flex cursor-pointer items-center gap-3 rounded-lg border px-3 py-2.5 text-sm ${
                reason === item.key ? "border-orange-500 bg-orange-50 font-semibold text-stone-900" : "border-stone-200 text-stone-700 hover:bg-stone-50"
              }`}
            >
              <input type="radio" name="report-reason" value={item.key} checked={reason === item.key} onChange={() => setReason(item.key)} className="accent-orange-600" />
              {item.label}
            </label>
          ))}
        </div>

        <div className="mt-5 flex justify-end gap-2">
          <button type="button" onClick={onCancel} disabled={submitting} className={btnOutline}>
            Cancel
          </button>
          <button type="button" onClick={() => onSubmit(reason)} disabled={!reason || submitting} className={btnSolid}>
            {submitting ? "Reporting..." : "Report"}
          </button>
        </div>
      </div>
    </div>
  );
}

function PostCard({ post, onLike, onDelete, onReport }) {
  const [expanded, setExpanded] = useState(false);

  const isLong = post.content.length > PREVIEW_LENGTH;
  const text = isLong && !expanded ? `${post.content.slice(0, PREVIEW_LENGTH).trimEnd()}...` : post.content;

  return (
    <article className={`${card} overflow-hidden`}>
      <header className="flex items-start gap-3 px-5 pt-5">
        <Link to={`/student/profile/${post.author.id}`} className="shrink-0">
          <Avatar name={post.author.name} src={post.author.profile_pic_url} size={44} />
        </Link>

        <div className="min-w-0 flex-1">
          <Link to={`/student/profile/${post.author.id}`} className="block truncate text-sm font-semibold text-stone-900 no-underline hover:text-orange-600">
            {post.author.name}
          </Link>
          {post.author.headline && <div className="truncate text-xs text-stone-500">{post.author.headline}</div>}
          <div className="mt-0.5 flex flex-wrap items-center gap-2 text-xs text-stone-400">
            <span>{timeAgo(post.created_at)}</span>
            {post.is_mine && post.status === "pending" && (
              <span className="rounded-full bg-amber-100 px-2 py-0.5 text-[11px] font-medium text-amber-700">Pending review</span>
            )}
            {post.is_mine && post.status === "rejected" && (
              <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-medium text-red-600">Not approved</span>
            )}
          </div>
        </div>

        {post.is_mine && (
          <button type="button" onClick={() => onDelete(post)} className={btnQuiet}>
            Delete
          </button>
        )}

        {!post.is_mine &&
          (post.reported_by_me ? (
            <span className="px-2 py-1 text-xs font-medium text-stone-400">Reported</span>
          ) : (
            <button type="button" onClick={() => onReport(post)} className={btnQuiet}>
              Report
            </button>
          ))}
      </header>

      {text && <p className="m-0 mt-3 whitespace-pre-wrap px-5 text-[15px] leading-relaxed text-stone-800 [overflow-wrap:anywhere]">{text}</p>}

      {isLong && (
        <button type="button" onClick={() => setExpanded((value) => !value)} className="mt-1 cursor-pointer border-0 bg-transparent px-5 py-0 text-xs font-semibold text-orange-600 hover:text-orange-700">
          {expanded ? "Show less" : "See more"}
        </button>
      )}

      {post.image_url && (
        <img src={assetUrl(post.image_url)} alt="Attached to the post" className="mt-3 block max-h-[480px] w-full border-y border-stone-100 bg-stone-50 object-contain" />
      )}

      <footer className="mx-5 mt-4 flex items-center justify-between border-t border-stone-100 py-2">
        <button
          type="button"
          onClick={() => onLike(post)}
          aria-pressed={post.liked_by_me}
          className={`flex cursor-pointer items-center gap-1.5 rounded-full border-0 bg-transparent px-3 py-1.5 text-sm font-semibold transition-colors ${
            post.liked_by_me ? "text-orange-600" : "text-stone-500 hover:bg-stone-100 hover:text-orange-600"
          }`}
        >
          <HeartIcon filled={post.liked_by_me} />
          {post.liked_by_me ? "Liked" : "Like"}
        </button>
        <span className="text-xs text-stone-500">
          {post.like_count} {post.like_count === 1 ? "like" : "likes"}
        </span>
      </footer>
    </article>
  );
}

const SHORTCUTS = [
  ["Practice problems", "/student/practice"],
  ["Contests", "/student/compete"],
  ["Jobs", "/student/jobs"],
  ["Play and Learn", "/student/games"],
];

const panelLink = "block text-sm font-semibold text-stone-800 no-underline hover:text-orange-600";

// Numbers come from the first page of the student's own posts, so "+" means there are more
function MyActivity({ navigate, postCount }) {
  const [mine, setMine] = useState(null);

  useEffect(() => {
    request(navigate, "?scope=mine").then(setMine).catch(() => {});
  }, [navigate, postCount]);

  if (!mine) return null;
  const more = mine.has_more ? "+" : "";
  const stats = [
    ["Posts", mine.posts.length],
    ["Likes", mine.posts.reduce((sum, p) => sum + p.like_count, 0)],
    ["Pending", mine.posts.filter((p) => p.status === "pending").length],
  ];

  return (
    <div className="grid grid-cols-3 border-t border-stone-100 py-3">
      {stats.map(([label, value]) => (
        <div key={label}>
          <div className="text-lg font-semibold">{value}{more}</div>
          <div className="text-xs text-stone-500">{label}</div>
        </div>
      ))}
    </div>
  );
}

function Panel({ title, to, children }) {
  return (
    <section className={`${card} p-4`}>
      <div className="mb-3 flex items-center justify-between">
        <h2 className="m-0 text-sm font-semibold">{title}</h2>
        {to && <Link to={to} className="text-xs font-semibold text-orange-600 no-underline">View all</Link>}
      </div>
      {children}
    </section>
  );
}

function Discover({ navigate }) {
  const [contests, setContests] = useState([]);
  const [jobs, setJobs] = useState([]);
  const [problem, setProblem] = useState(null);

  useEffect(() => {
    studentRequest(navigate, "/contests").then((d) => setContests(d.upcoming.slice(0, 3))).catch(() => {});
    studentRequest(navigate, "/jobs?search=").then((d) => setJobs(d.jobs.slice(0, 3))).catch(() => {});
    studentRequest(navigate, "/problems?page=1&status=unsolved")
      .then((d) => setProblem(d.problems[new Date().getDate() % d.problems.length] ?? null))
      .catch(() => {});
  }, [navigate]);

  return (
    <>
      {problem && (
        <section className="rounded-xl bg-gradient-to-br from-[#1c120d] to-[#7c2d12] p-4 text-white">
          <p className="m-0 text-xs font-semibold text-orange-300">Problem of the day</p>
          <p className="m-0 mt-2 font-semibold">{problem.problem_name}</p>
          <Link to={`/student/problems/${problem.problem_id}`} className="mt-3 inline-block rounded-full bg-white px-4 py-1.5 text-sm font-semibold text-orange-700 no-underline">
            Solve now
          </Link>
        </section>
      )}

      {contests.length > 0 && (
        <Panel title="Upcoming contests" to="/student/compete">
          <ul className="m-0 list-none space-y-3 p-0">
            {contests.map((c) => (
              <li key={c.contest_id}>
                <Link to={`/student/compete/${c.contest_id}`} className={panelLink}>{c.contest_name}</Link>
                <span className="text-xs text-stone-500">{formatDateTime(c.start_time)}</span>
              </li>
            ))}
          </ul>
        </Panel>
      )}

      {jobs.length > 0 && (
        <Panel title="Open jobs" to="/student/jobs">
          <ul className="m-0 list-none space-y-3 p-0">
            {jobs.map((job) => (
              <li key={job.job_id} className="flex items-center gap-3">
                <Avatar name={job.company_name} src={job.logo_url} size={36} />
                <div className="min-w-0">
                  <Link to={`/student/jobs/${job.job_id}`} className={`${panelLink} truncate`}>{job.job_name}</Link>
                  <span className="block truncate text-xs text-stone-500">{job.company_name}</span>
                </div>
              </li>
            ))}
          </ul>
        </Panel>
      )}
    </>
  );
}

const Post = () => {
  const navigate = useNavigate();
  const fileInput = useRef(null);

  const [viewer, setViewer] = useState(null);
  const [scope, setScope] = useState("all");
  const [posts, setPosts] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [loadError, setLoadError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [draft, setDraft] = useState("");
  const [image, setImage] = useState(null);
  const [posting, setPosting] = useState(false);
  const [notice, setNotice] = useState(null);
  const [reportTarget, setReportTarget] = useState(null);
  const [reporting, setReporting] = useState(false);

  useEffect(() => {
    if (!localStorage.getItem("token")) {
      navigate("/login");
      return;
    }

    let cancelled = false;
    setPosts(null);
    setLoadError("");

    request(navigate, `?scope=${scope}`)
      .then((data) => {
        if (cancelled) return;
        setViewer(data.viewer);
        setPosts(data.posts);
        setHasMore(data.has_more);
      })
      .catch((err) => {
        if (!cancelled) setLoadError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [scope, reloadKey, navigate]);

  useEffect(() => {
    if (!notice) return;
    const timer = setTimeout(() => setNotice(null), 4500);
    return () => clearTimeout(timer);
  }, [notice]);

  useEffect(() => {
    return () => {
      if (image) URL.revokeObjectURL(image.preview);
    };
  }, [image]);

  const Navbar = viewer?.is_premium ? StudentNavbarPreminum : StudentNavbar;

  const patchPost = (postId, changes) => {
    setPosts((current) => (current ? current.map((p) => (p.post_id === postId ? { ...p, ...changes } : p)) : current));
  };

  const onPickImage = (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;

    if (!IMAGE_TYPES.includes(file.type)) {
      setNotice({ type: "error", text: "Please choose a JPG, PNG or WebP image" });
      return;
    }

    if (file.size > MAX_IMAGE_BYTES) {
      setNotice({ type: "error", text: "The image must be 3 MB or smaller" });
      return;
    }

    setImage({ file, preview: URL.createObjectURL(file) });
  };

  const submitPost = async (e) => {
    if (e) e.preventDefault();

    const content = draft.trim();
    if ((!content && !image) || posting) return;

    setPosting(true);

    try {
      const body = new FormData();
      body.append("content", content);
      if (image) body.append("file", image.file);

      const data = await request(navigate, "", { method: "POST", body });

      setDraft("");
      setImage(null);
      setPosts((current) => {
        if (!current) return current;
        if (data.post.status !== "approved" && scope === "all") return current;
        return [data.post, ...current];
      });
      setNotice({ type: "ok", text: data.message });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setPosting(false);
    }
  };

  const onComposerKeyDown = (e) => {
    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) {
      e.preventDefault();
      submitPost();
    }
  };

  const toggleLike = async (post) => {
    const nextLiked = !post.liked_by_me;

    patchPost(post.post_id, {
      liked_by_me: nextLiked,
      like_count: Math.max(0, post.like_count + (nextLiked ? 1 : -1)),
    });

    try {
      const data = await request(navigate, `/${post.post_id}/like`, { method: nextLiked ? "POST" : "DELETE" });
      patchPost(post.post_id, { liked_by_me: data.liked, like_count: data.like_count });
    } catch (err) {
      patchPost(post.post_id, { liked_by_me: post.liked_by_me, like_count: post.like_count });
      setNotice({ type: "error", text: err.message });
    }
  };

  const deletePost = async (post) => {
    if (!window.confirm("Delete this post? This can't be undone.")) return;

    try {
      await request(navigate, `/${post.post_id}`, { method: "DELETE" });
      setPosts((current) => (current ? current.filter((p) => p.post_id !== post.post_id) : current));
      setNotice({ type: "ok", text: "Post deleted" });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    }
  };

  const submitReport = async (reason) => {
    if (!reportTarget || reporting) return;
    setReporting(true);

    try {
      const data = await request(navigate, `/${reportTarget.post_id}/report`, {
        method: "POST",
        body: JSON.stringify({ reason }),
        json: true,
      });
      patchPost(reportTarget.post_id, { reported_by_me: true });
      setNotice({ type: "ok", text: data.message });
      setReportTarget(null);
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setReporting(false);
    }
  };

  const loadMore = async () => {
    if (!posts || posts.length === 0 || loadingMore) return;

    setLoadingMore(true);

    try {
      const data = await request(navigate, `?scope=${scope}&before=${posts[posts.length - 1].post_id}`);
      setPosts((current) => {
        const seen = new Set(current.map((p) => p.post_id));
        return [...current, ...data.posts.filter((p) => !seen.has(p.post_id))];
      });
      setHasMore(data.has_more);
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setLoadingMore(false);
    }
  };

  const firstName = viewer ? viewer.name.split(" ")[0] : "";
  const canPost = (draft.trim().length > 0 || image) && !posting;

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900 lg:flex lg:h-screen lg:flex-col lg:overflow-hidden [&_button]:font-[inherit] [&_textarea]:font-[inherit]">
      <Navbar />

      {notice && (
        <div
          role="status"
          className={`fixed right-5 top-20 z-50 max-w-sm rounded-lg border px-4 py-3 text-sm font-medium shadow-lg ${
            notice.type === "ok" ? "border-stone-900 bg-stone-900 text-white" : "border-red-200 bg-red-50 text-red-700"
          }`}
        >
          {notice.text}
        </div>
      )}

      {reportTarget && <ReportDialog submitting={reporting} onCancel={() => setReportTarget(null)} onSubmit={submitReport} />}

      <div className="mx-auto grid w-full max-w-7xl items-start gap-6 px-4 md:px-6 lg:min-h-0 lg:flex-1 lg:grid-rows-[minmax(0,1fr)] lg:items-stretch lg:grid-cols-[16rem_minmax(0,1fr)_17rem]">
        <aside className="hidden space-y-4 py-6 lg:block lg:min-h-0 lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          {viewer && (
            <section className={`${card} overflow-hidden text-center`}>
              <div className="h-20 bg-gradient-to-br from-[#1c120d] to-[#7c2d12]" />
              <div className="-mt-9 flex justify-center">
                <div className="rounded-full bg-white p-1">
                  <Avatar name={viewer.name} src={viewer.profile_pic_url} size={64} />
                </div>
              </div>
              <div className="px-4 pb-5 pt-2">
                <p className="m-0 font-semibold">{viewer.name}</p>
                {viewer.headline && <p className="m-0 mt-1 text-xs text-stone-500">{viewer.headline}</p>}
              </div>
              <MyActivity navigate={navigate} postCount={posts?.length} />
            </section>
          )}

          <Panel title="Shortcuts">
            <ul className="m-0 list-none space-y-1 p-0">
              {SHORTCUTS.map(([label, to]) => (
                <li key={to}>
                  <Link to={to} className={`${panelLink} rounded-md px-2 py-2 hover:bg-stone-100`}>{label}</Link>
                </li>
              ))}
            </ul>
          </Panel>
        </aside>

        <main className="mx-auto w-full min-w-0 max-w-2xl pb-16 pt-6 lg:min-h-0 lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden lg:pr-2">
          <Link to="/student" className={linkSmall}>
            ← Back to home
          </Link>
          <h1 className="m-0 mt-2 text-3xl font-semibold text-stone-900">Posts</h1>
          <p className="m-0 mb-5 mt-1 text-sm text-stone-500">Share tips, wins and questions with other CodeQuest students.</p>

          <form onSubmit={submitPost} className={`${card} mb-5 p-5`}>
            <div className="flex gap-3">
              {viewer && <Avatar name={viewer.name} src={viewer.profile_pic_url} size={44} />}
              <div className="min-w-0 flex-1">
                <textarea
                  value={draft}
                  onChange={(e) => setDraft(e.target.value)}
                  onKeyDown={onComposerKeyDown}
                  maxLength={MAX_LENGTH}
                  rows={3}
                  placeholder={firstName ? `What's on your mind, ${firstName}?` : "What's on your mind?"}
                  className="box-border w-full resize-none rounded-lg border border-transparent bg-stone-100 px-4 py-3 text-sm text-stone-900 outline-none placeholder:text-stone-400 focus:border-orange-500 focus:bg-white"
                />

                {image && (
                  <div className="relative mt-3 inline-block">
                    <img src={image.preview} alt="Selected to upload" className="block max-h-56 max-w-full rounded-lg border border-stone-200 object-contain" />
                    <button
                      type="button"
                      onClick={() => setImage(null)}
                      aria-label="Remove photo"
                      className="absolute -right-2 -top-2 grid h-6 w-6 cursor-pointer place-items-center rounded-full border border-stone-200 bg-white p-0 text-sm leading-none text-stone-600 shadow hover:bg-stone-100"
                    >
                      ×
                    </button>
                  </div>
                )}

                <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <input ref={fileInput} type="file" accept="image/jpeg,image/png,image/webp" onChange={onPickImage} className="hidden" />
                    <button type="button" onClick={() => fileInput.current?.click()} disabled={posting} className={btnOutline}>
                      Add photo
                    </button>
                    <span className="text-xs text-stone-400">
                      {draft.length}/{MAX_LENGTH}
                    </span>
                  </div>
                  <button type="submit" disabled={!canPost} className={btnSolid}>
                    {posting ? "Posting..." : "Post"}
                  </button>
                </div>
                <p className="m-0 mt-2 text-[11px] text-stone-400">Ctrl+Enter to post</p>
              </div>
            </div>
          </form>

          <div className="mb-4 flex gap-6 border-b border-stone-200">
            {[
              { key: "all", label: "All posts" },
              { key: "mine", label: "My posts" },
            ].map((tab) => (
              <button
                key={tab.key}
                type="button"
                onClick={() => setScope(tab.key)}
                className={`cursor-pointer border-0 border-b-2 border-solid bg-transparent px-1 py-2 text-sm font-semibold ${
                  scope === tab.key ? "border-orange-600 text-orange-600" : "border-transparent text-stone-500 hover:text-stone-900"
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          {loadError ? (
            <div className={`${card} p-8 text-center`}>
              <p className="m-0 mb-3 text-sm text-red-600">{loadError}</p>
              <button type="button" onClick={() => setReloadKey((key) => key + 1)} className={btnOutline}>
                Try again
              </button>
            </div>
          ) : posts === null ? (
            <p className="py-16 text-center text-sm text-stone-500">Loading posts...</p>
          ) : posts.length === 0 ? (
            <div className={`${card} p-10 text-center`}>
              <p className="m-0 text-sm font-semibold text-stone-800">{scope === "all" ? "No posts yet" : "You haven't posted yet"}</p>
              <p className="m-0 mt-1 text-xs text-stone-500">
                {scope === "all" ? "Be the first to share something with the community." : "Write your first post above."}
              </p>
            </div>
          ) : (
            <div className="flex flex-col gap-4">
              {posts.map((post) => (
                <PostCard key={post.post_id} post={post} onLike={toggleLike} onDelete={deletePost} onReport={setReportTarget} />
              ))}

              {hasMore && (
                <div className="flex justify-center pt-2">
                  <button type="button" onClick={loadMore} disabled={loadingMore} className={btnOutline}>
                    {loadingMore ? "Loading..." : "Load more posts"}
                  </button>
                </div>
              )}
            </div>
          )}
        </main>

        <aside className="hidden space-y-4 py-6 lg:block lg:min-h-0 lg:overflow-y-auto [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <Discover navigate={navigate} />
          <section className={`${card} p-5`}>
            <h2 className="m-0 text-sm font-semibold">Community guidelines</h2>
            <ul className="m-0 mt-3 list-disc space-y-2 pl-4 text-xs leading-relaxed text-stone-500">
              <li>Be respectful. No harassment or bullying.</li>
              <li>No spam or advertising.</li>
              <li>Keep content appropriate and accurate.</li>
              <li>Report anything that breaks these rules.</li>
            </ul>
          </section>
        </aside>
      </div>
    </div>
  );
};

export default Post;