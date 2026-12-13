import AdminLayout from "../Admin_Components/AdminLayout";
import ComingSoon from "../Admin_Components/ComingSoon";

export default function AdminContests() {
  return (
    <AdminLayout title="Contests">
      <ComingSoon
        heading="Contest management is on its way"
        description="Soon you will be able to create and schedule contests for the whole platform from here."
        planned={[
          "Create rated and unrated contests",
          "Pick problems and set their points",
          "Set the start and end time",
          "Watch live standings and final ranks",
        ]}
      />
    </AdminLayout>
  );
}