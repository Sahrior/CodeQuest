import AdminContestForm from "../../Admin/Admin_Pages/AdminContestForm";
import CompanyLayout from "../Company_Components/CompanyLayout";
import { companyRequest } from "../Company_Components/companyApi";

// The same contest editor the admin uses, saved through the company API.
export default function CompanyContestForm() {
  return <AdminContestForm Layout={CompanyLayout} request={companyRequest} listPath="/company/contests" forCompany />;
}