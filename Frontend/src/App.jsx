import { Routes, Route } from "react-router-dom";
import Landing from "./pages/Landing";
import Signup from "./pages/Signup";
import Login from "./pages/Login";
import ProtectedRoute from "./components/ProtectedRoute";
import StudentHome from "./Student/Student_Pages/StudentHome";
import StudentProfile from "./Student/Student_Pages/StudentProfile";
import Edit_profile from "./Student/Student_Pages/Edit_profile";
import SkillTest from "./Student/Student_Pages/SkillTest";
import Messages from "./Student/Student_Pages/Messages";
import Post from "./Student/Student_Pages/Post";
import Games from "./Student/Student_Pages/Games";
import Game1 from "./Student/Student_Pages/Game1";
import Compete from "./Student/Student_Pages/Compete";
import ContestDetail from "./Student/Student_Pages/ContestDetail";
import Practice from "./Student/Student_Pages/Practice";
import LeaderboardPage from "./Student/Student_Pages/LeaderboardPage";
import ProblemPage from "./Student/Student_Pages/ProblemPage";
import CompanyHome from "./Company/Company_Pages/CompanyHome";
import AdminHome from "./Admin/Admin_Pages/AdminHome";
import AdminCompanies from "./Admin/Admin_Pages/AdminCompanies";
import AdminPosts from "./Admin/Admin_Pages/AdminPosts";
import ContestSubmissions from "./components/ContestSubmissions";
import AdminContests from "./Admin/Admin_Pages/AdminContests";
import AdminContestForm from "./Admin/Admin_Pages/AdminContestForm";
import AdminInterviews from "./Admin/Admin_Pages/AdminInterviews";
import Game2 from "./Student/Student_Pages/Game2";
import Game3 from "./Student/Student_Pages/Game3";
import CompanyProfile from "./Company/Company_Pages/CompanyProfile";
import CreateJob from "./Company/Company_Pages/CreateJob";
import ManageJobs from "./Company/Company_Pages/ManageJobs";
import JobApplicants from "./Company/Company_Pages/JobApplicants";
import CompanyContests from "./Company/Company_Pages/CompanyContests";
import CompanyContestForm from "./Company/Company_Pages/CompanyContestForm";
import Apply from "./Student/Student_Pages/Apply";
import JobDetail from "./Student/Student_Pages/JobDetail";


export default function App() {
  return (
    <Routes>
      <Route path="/" element={<Landing />} />
      <Route path="/signup" element={<Signup />} />
      <Route path="/login" element={<Login />} />

      <Route
        path="/student"
        element={
          <ProtectedRoute role="Student">
            <StudentHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/profile/:id"
        element={
          <ProtectedRoute role="Student">
            <StudentProfile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/skill-test"
        element={
          <ProtectedRoute role="Student">
            <SkillTest />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/edit-profile"
        element={
          <ProtectedRoute role="Student">
            <Edit_profile />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/messages"
        element={
          <ProtectedRoute role="Student">
            <Messages />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/messages/:studentId"
        element={
          <ProtectedRoute role="Student">
            <Messages />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/posts"
        element={
          <ProtectedRoute role="Student">
            <Post />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/compete"
        element={
          <ProtectedRoute role="Student">
            <Compete />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/compete/:contestId"
        element={
          <ProtectedRoute role="Student">
            <ContestDetail />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/compete/:contestId/problem/:problemId"
        element={
          <ProtectedRoute role="Student">
            <ProblemPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/practice"
        element={
          <ProtectedRoute role="Student">
            <Practice />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/problems/:problemId"
        element={
          <ProtectedRoute role="Student">
            <ProblemPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/leaderboard"
        element={
          <ProtectedRoute role="Student">
            <LeaderboardPage />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/games"
        element={
          <ProtectedRoute role="Student">
            <Games />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/games/1"
        element={
          <ProtectedRoute role="Student">
            <Game1 />
          </ProtectedRoute>
        }
      />

      <Route
        path="/student/games/2"
        element={
          <ProtectedRoute role="Student">
            <Game2 />
          </ProtectedRoute>
        }
      />

      <Route 
        path="/student/games/3" 
        element={
          <ProtectedRoute role="Student">
            <Game3 />
          </ProtectedRoute>
        } 
      />

      <Route
  path="/company/profile"
  element={
    <ProtectedRoute role="Company">
      <CompanyProfile />
    </ProtectedRoute>
  }
/>
<Route
  path="/company/create-job"
  element={
    <ProtectedRoute role="Company">
      <CreateJob />
    </ProtectedRoute>
  }
/>
<Route
  path="/company/jobs"
  element={
    <ProtectedRoute role="Company">
      <ManageJobs />
    </ProtectedRoute>
  }
/>


      <Route
        path="/company"
        element={
          <ProtectedRoute role="Company">
            <CompanyHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin"
        element={
          <ProtectedRoute role="Admin">
            <AdminHome />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/companies"
        element={
          <ProtectedRoute role="Admin">
            <AdminCompanies />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/posts"
        element={
          <ProtectedRoute role="Admin">
            <AdminPosts />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/contests"
        element={
          <ProtectedRoute role="Admin">
            <AdminContests />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/contests/new"
        element={
          <ProtectedRoute role="Admin">
            <AdminContestForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/contests/:id/edit"
        element={
          <ProtectedRoute role="Admin">
            <AdminContestForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/interviews"
        element={
          <ProtectedRoute role="Admin">
            <AdminInterviews />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/jobs"
        element={
          <ProtectedRoute role="Student">
            <Apply />
          </ProtectedRoute>
        }
      />
      <Route
        path="/student/jobs/:jobId"
        element={
          <ProtectedRoute role="Student">
            <JobDetail />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/jobs/:id"
        element={
          <ProtectedRoute role="Company">
            <JobApplicants />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/jobs/:id/edit"
        element={
          <ProtectedRoute role="Company">
            <CreateJob />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/contests"
        element={
          <ProtectedRoute role="Company">
            <CompanyContests />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/contests/new"
        element={
          <ProtectedRoute role="Company">
            <CompanyContestForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/contests/:id/edit"
        element={
          <ProtectedRoute role="Company">
            <CompanyContestForm />
          </ProtectedRoute>
        }
      />
      <Route
        path="/admin/contests/:id/submissions"
        element={
          <ProtectedRoute role="Admin">
            <ContestSubmissions role="Admin" />
          </ProtectedRoute>
        }
      />
      <Route
        path="/company/contests/:id/submissions"
        element={
          <ProtectedRoute role="Company">
            <ContestSubmissions role="Company" />
          </ProtectedRoute>
        }
      />
    </Routes>
  );
}