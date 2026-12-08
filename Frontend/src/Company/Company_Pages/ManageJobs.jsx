import { Link } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, btnOutline } from "../Company_Components/companyShared";

const ManageJobs = () => {
  return (
    <CompanyLayout title="Manage Jobs">
      <Card>
        <div className="py-10 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-orange-100 text-orange-600">
            <svg
              className="h-7 w-7"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              strokeWidth="1.8"
              strokeLinecap="round"
              strokeLinejoin="round"
            >
              <path d="M3 7h18v13H3zM8 7V4h8v3" />
            </svg>
          </div>
          <h2 className="m-0 text-lg font-semibold text-stone-900">Job management is coming soon</h2>
          <p className="m-0 mx-auto mb-5 mt-2 max-w-md text-sm leading-relaxed text-stone-500">
            This page will list your jobs, their applicants and contest results, and let you shortlist, reject or
            select candidates. Your dashboard already shows the numbers for any jobs you have.
          </p>
          <Link to="/company" className={btnOutline}>
            Back to dashboard
          </Link>
        </div>
      </Card>
    </CompanyLayout>
  );
};

export default ManageJobs;