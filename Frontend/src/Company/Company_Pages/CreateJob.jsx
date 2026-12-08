import { Link } from "react-router-dom";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { Card, btnOutline } from "../Company_Components/companyShared";

const CreateJob = () => {
  return (
    <CompanyLayout title="Create Job">
      <Card>
        <div className="py-10 text-center">
          <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-2xl bg-orange-100 text-2xl text-orange-600">
            +
          </div>
          <h2 className="m-0 text-lg font-semibold text-stone-900">Job posting is coming soon</h2>
          <p className="m-0 mx-auto mb-5 mt-2 max-w-md text-sm leading-relaxed text-stone-500">
            You will be able to create a job here, attach an optional coding contest, choose how many top
            candidates to shortlist and review their CVs. For now, finish your company profile so students know
            who you are.
          </p>
          <Link to="/company/profile" className={btnOutline}>
            Edit company profile
          </Link>
        </div>
      </Card>
    </CompanyLayout>
  );
};

export default CreateJob;