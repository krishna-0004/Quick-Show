import React from "react";
import { Link } from "react-router-dom";
import { LuArrowLeft, LuFilm } from "react-icons/lu";
import Card from "../../components/ui/Card";
import Button from "../../components/ui/Button";
import { useDocumentTitle } from "../../utils/useDocumentTitle";

const NotFoundPage = () => {
  useDocumentTitle("Page Not Found", "The requested page could not be found on QuickShow.");
  return (
    <div className="max-w-lg mx-auto px-4 py-20">
      <Card className="p-8 text-center space-y-4">
        <div className="w-12 h-12 rounded-2xl bg-white/[0.06] border border-white/10 text-zinc-300 flex items-center justify-center mx-auto">
          <LuFilm className="w-6 h-6" />
        </div>
        <p className="font-heading text-4xl font-bold text-[#E11D48]">404</p>
        <h1 className="font-heading text-xl font-semibold text-white">
          Page not found
        </h1>
        <p className="text-sm text-zinc-400">
          The page you requested does not exist or may have moved.
        </p>
        <div className="pt-2">
          <Link to="/">
            <Button>
              <LuArrowLeft className="w-4 h-4" />
              Back to Home
            </Button>
          </Link>
        </div>
      </Card>
    </div>
  );
};

export default NotFoundPage;
