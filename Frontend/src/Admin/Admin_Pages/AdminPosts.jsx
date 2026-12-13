import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import AdminLayout from "../Admin_Components/AdminLayout";
import { Avatar, Toast } from "../Admin_Components/adminShared";
import { adminRequest, assetUrl, btnDanger, btnOutline, cardCls, timeAgo, useNoticeTimeout } from "../Admin_Components/adminUtils";

const REASON_LABELS = {
  spam: "Spam",
  harassment: "Harassment",
  inappropriate: "Inappropriate content",
  misinformation: "Misinformation",
  other: "Other",
};

const PREVIEW_LENGTH = 400;

function ReportBadge({ count }) {
  if (count === 0) return null;

  const tone =
    count >= 5
      ? "bg-red-600 text-white"
      : count >= 3
        ? "bg-red-100 text-red-700"
        : "bg-amber-100 text-amber-700";

  return (
    <span className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${tone}`}>
      {count} {count === 1 ? "report" : "reports"}
    </span>
  );
}

function ReportList({ postId }) {
  const navigate = useNavigate();
  const [reports, setReports] = useState(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    adminRequest(navigate, `/posts/${postId}/reports`)
      .then((data) => !cancelled && setReports(data.reports))
      .catch((err) => !cancelled && setError(err.message));

    return () => {
      cancelled = true;
    };
  }, [postId, navigate]);

  if (error) return <p className="m-0 text-xs text-red-600">{error}</p>;
  if (!reports) return <p className="m-0 text-xs text-slate-500">Loading reports...</p>;
  if (reports.length === 0) return <p className="m-0 text-xs text-slate-500">No reports.</p>;

  return (
    <ul className="m-0 flex list-none flex-col gap-1.5 p-0">
      {reports.map((r) => (
        <li key={`${r.student_id}`} className="flex flex-wrap items-center gap-x-2 text-xs text-slate-600">
          <span className="font-semibold text-slate-800">{r.name}</span>
          <span className="rounded bg-slate-100 px-1.5 py-0.5 font-medium">{REASON_LABELS[r.reason] || r.reason}</span>
          <span className="text-slate-400">{timeAgo(r.created_at)}</span>
        </li>
      ))}
    </ul>
  );
}

function PostRow({ post, busy, onDelete, onDismiss }) {
  const [expanded, setExpanded] = useState(false);
  const [showReports, setShowReports] = useState(false);

  const isLong = post.content.length > PREVIEW_LENGTH;
  const text = isLong && !expanded ? `${post.content.slice(0, PREVIEW_LENGTH).trimEnd()}...` : post.content;

  return (
    <article className={`${cardCls} p-5 ${post.report >= 3 ? "border-red-200" : ""}`}>
      <header className="flex items-start gap-3">
        <Avatar name={post.author.name} src={post.author.profile_pic_url} size={42} />
        <div className="min-w-0 flex-1">
          <div className="truncate text-sm font-semibold text-slate-900">{post.author.name}</div>
          <div className="truncate text-xs text-slate-500">
            {post.author.email} · {timeAgo(post.created_at)}
          </div>
        </div>
        <ReportBadge count={post.report} />
      </header>

      {text && (
        <p className="m-0 mt-3 whitespace-pre-wrap text-sm leading-relaxed text-slate-800 [overflow-wrap:anywhere]">{text}</p>
      )}

      {isLong && (
        <button
          type="button"
          onClick={() => setExpanded((v) => !v)}
          className="mt-1 cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-orange-600 hover:text-orange-700"
        >
          {expanded ? "Show less" : "See more"}
        </button>
      )}

      {post.image_url && (
        <img
          src={assetUrl(post.image_url)}
          alt="Attached to the post"
          className="mt-3 block max-h-[360px] w-full rounded-xl border border-slate-100 bg-slate-50 object-contain"
        />
      )}

      {showReports && (
        <div className="mt-3 rounded-lg bg-slate-50 px-4 py-3">
          <ReportList postId={post.post_id} />
        </div>
      )}

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-slate-100 pt-3">
        <div className="flex items-center gap-3 text-xs text-slate-500">
          <span>
            {post.like_count} {post.like_count === 1 ? "like" : "likes"}
          </span>
          {post.report > 0 && (
            <button
              type="button"
              onClick={() => setShowReports((v) => !v)}
              className="cursor-pointer border-0 bg-transparent p-0 text-xs font-semibold text-orange-600 hover:text-orange-700"
            >
              {showReports ? "Hide reports" : "View reports"}
            </button>
          )}
        </div>
        <div className="flex gap-2">
          {post.report > 0 && (
            <button type="button" className={btnOutline} disabled={busy} onClick={() => onDismiss(post)}>
              Dismiss reports
            </button>
          )}
          <button type="button" className={btnDanger} disabled={busy} onClick={() => onDelete(post)}>
            Delete post
          </button>
        </div>
      </footer>
    </article>
  );
}

export default function AdminPosts() {
  const navigate = useNavigate();
  const [filter, setFilter] = useState("reported");
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [posts, setPosts] = useState(null);
  const [counts, setCounts] = useState(null);
  const [hasMore, setHasMore] = useState(false);
  const [page, setPage] = useState(0);
  const [error, setError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [loadingMore, setLoadingMore] = useState(false);
  const [busyId, setBusyId] = useState(null);
  const [notice, setNotice] = useState(null);

  useNoticeTimeout(notice, setNotice);

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 300);
    return () => clearTimeout(timer);
  }, [search]);

  const buildQuery = useCallback(
    (pageNumber) => {
      const params = new URLSearchParams({ filter, page: String(pageNumber) });
      if (debounced) params.set("q", debounced);
      return `/posts?${params}`;
    },
    [filter, debounced]
  );

  useEffect(() => {
    let cancelled = false;

    adminRequest(navigate, buildQuery(0))
      .then((data) => {
        if (cancelled) return;
        setPosts(data.posts);
        setCounts(data.counts);
        setHasMore(data.has_more);
        setPage(0);
        setError("");
      })
      .catch((err) => {
        if (!cancelled) setError(err.message);
      });

    return () => {
      cancelled = true;
    };
  }, [buildQuery, reloadKey, navigate]);

  const loadMore = async () => {
    if (loadingMore) return;
    setLoadingMore(true);

    try {
      const data = await adminRequest(navigate, buildQuery(page + 1));
      setPosts((current) => {
        const seen = new Set(current.map((p) => p.post_id));
        return [...current, ...data.posts.filter((p) => !seen.has(p.post_id))];
      });
      setHasMore(data.has_more);
      setPage((p) => p + 1);
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setLoadingMore(false);
    }
  };

  const deletePost = async (post) => {
    if (!window.confirm("Delete this post from the platform? This can't be undone.")) return;
    setBusyId(post.post_id);

    try {
      const data = await adminRequest(navigate, `/posts/${post.post_id}`, { method: "DELETE" });
      setPosts((current) => current.filter((p) => p.post_id !== post.post_id));
      setCounts((c) => (c ? { all: c.all - 1, reported: post.report > 0 ? c.reported - 1 : c.reported } : c));
      setNotice({ type: "ok", text: data.message });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const dismissReports = async (post) => {
    setBusyId(post.post_id);

    try {
      const data = await adminRequest(navigate, `/posts/${post.post_id}/dismiss-reports`, { method: "POST" });
      setCounts((c) => (c ? { ...c, reported: Math.max(0, c.reported - 1) } : c));
      setPosts((current) =>
        filter === "reported"
          ? current.filter((p) => p.post_id !== post.post_id)
          : current.map((p) => (p.post_id === post.post_id ? { ...p, report: 0 } : p))
      );
      setNotice({ type: "ok", text: data.message });
    } catch (err) {
      setNotice({ type: "error", text: err.message });
    } finally {
      setBusyId(null);
    }
  };

  const tabs = [
    { key: "reported", label: "Most reported", count: counts?.reported },
    { key: "all", label: "All posts", count: counts?.all },
  ];

  return (
    <AdminLayout title="Community">
      <Toast notice={notice} />

      <p className="m-0 mb-5 text-sm text-slate-500">
        Students report posts that break the community guidelines. Posts with the most reports appear first.
      </p>

      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex gap-2">
          {tabs.map((tab) => (
            <button
              key={tab.key}
              type="button"
              onClick={() => {
                setPosts(null);
                setFilter(tab.key);
              }}
              className={`cursor-pointer rounded-full border px-4 py-1.5 text-sm font-semibold ${
                filter === tab.key
                  ? "border-orange-500 bg-orange-500 text-white"
                  : "border-slate-200 bg-white text-slate-600 hover:bg-slate-50"
              }`}
            >
              {tab.label}
              {tab.count !== undefined && <span className="ml-1.5 opacity-80">{tab.count}</span>}
            </button>
          ))}
        </div>

        <input
          type="search"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          placeholder="Search posts or authors"
          className="w-full rounded-lg border border-slate-200 bg-white px-3 py-2 text-sm outline-none focus:border-orange-400 focus:ring-2 focus:ring-orange-100 sm:w-64"
        />
      </div>

      {error ? (
        <div className={`${cardCls} p-10 text-center`}>
          <p className="m-0 mb-4 text-sm text-red-600">{error}</p>
          <button
            type="button"
            className={btnOutline}
            onClick={() => {
              setError("");
              setPosts(null);
              setReloadKey((k) => k + 1);
            }}
          >
            Try again
          </button>
        </div>
      ) : posts === null ? (
        <p className="py-20 text-center text-sm text-slate-500">Loading posts...</p>
      ) : posts.length === 0 ? (
        <div className={`${cardCls} p-12 text-center`}>
          <p className="m-0 text-sm font-semibold text-slate-800">
            {filter === "reported" && !debounced ? "No reported posts" : "No posts found"}
          </p>
          <p className="m-0 mt-1 text-xs text-slate-500">
            {filter === "reported" && !debounced ? "The community is behaving. Nothing to review." : "Try a different search."}
          </p>
        </div>
      ) : (
        <div className="flex flex-col gap-4">
          {posts.map((post) => (
            <PostRow
              key={post.post_id}
              post={post}
              busy={busyId === post.post_id}
              onDelete={deletePost}
              onDismiss={dismissReports}
            />
          ))}

          {hasMore && (
            <div className="flex justify-center pt-2">
              <button type="button" className={btnOutline} disabled={loadingMore} onClick={loadMore}>
                {loadingMore ? "Loading..." : "Load more posts"}
              </button>
            </div>
          )}
        </div>
      )}
    </AdminLayout>
  );
}