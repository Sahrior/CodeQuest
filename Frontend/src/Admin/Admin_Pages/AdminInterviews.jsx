import AdminLayout from "../Admin_Components/AdminLayout";
import ComingSoon from "../Admin_Components/ComingSoon";

export default function AdminInterviews() {
  return (
    <AdminLayout title="Interviews">
      <ComingSoon
        heading="Mock interviews are on their way"
        description="Premium students can book mock interviews. This is where admins will schedule and run them."
        planned={[
          "See upcoming and completed interviews",
          "Schedule a session and share the meeting link",
          "Leave feedback and a 1-10 rating",
        ]}
      />
    </AdminLayout>
  );
}