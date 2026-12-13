import React from "react";
import { Link, Navigate, useLocation } from "react-router-dom";
import { LuArrowLeft, LuShieldAlert } from "react-icons/lu";
import { useAuth } from "../../context/AuthContext.jsx";
import Loader from "../Loader.jsx";
import Card from "../ui/Card.jsx";
import Button from "../ui/Button.jsx";

const AdminRoute = ({ children }) => {
  const { user, loading, isAdmin } = useAuth();
  const location = useLocation();

  if (loading) {
    return <Loader />;
  }

  if (!user) {
    return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  }

  if (!isAdmin()) {
    return (
      <div className="max-w-lg mx-auto px-4 py-16">
        <Card className="p-8 text-center space-y-4">
          <div className="w-12 h-12 rounded-2xl bg-rose-500/15 border border-rose-500/30 text-[#E11D48] flex items-center justify-center mx-auto">
            <LuShieldAlert className="w-6 h-6" />
          </div>
          <h1 className="font-heading text-2xl font-bold text-white">
            Admin Access Required
          </h1>
          <p className="text-sm text-zinc-400 leading-relaxed">
            Your account ({user.email || user.name}) does not have administrator permissions to view this console.
          </p>
          <div className="pt-2">
            <Link to="/">
              <Button variant="secondary" size="md">
                <LuArrowLeft className="w-4 h-4" />
                Back to Home
              </Button>
            </Link>
          </div>
        </Card>
      </div>
    );
  }

  return children;
};

export default AdminRoute;
