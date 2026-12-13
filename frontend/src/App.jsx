import React, { Suspense, lazy } from "react";
import { Routes, Route } from "react-router-dom";
import { ToastContainer } from "react-toastify";
import "react-toastify/dist/ReactToastify.css";

import AdminRoute from "./components/Admin/AdminRoute";
import DashboardLayout from "./components/Admin/DashboardLayout";
import Loader from "./components/Loader";
import Navbar from "./components/Navbar";
import ProtectedRoute from "./components/ProtectedRoute";
import Footer from "./components/Footer";

const HomePage = lazy(() => import("./pages/user/HomePage"));
const BookingPage = lazy(() => import("./pages/user/BookingPage"));
const AboutUs = lazy(() => import("./pages/user/AboutUs"));
const Contact = lazy(() => import("./pages/user/Contact"));
const LoginPage = lazy(() => import("./pages/user/LoginPage"));
const NotFoundPage = lazy(() => import("./pages/user/NotFoundPage"));
const MyBookings = lazy(() => import("./pages/user/MyBookings"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const AdminMovies = lazy(() => import("./pages/admin/AdminMovies"));
const ShowAdmin = lazy(() => import("./pages/admin/ShowAdmin"));
const Show = lazy(() => import("./pages/admin/Show"));

function App() {
  return (
    <div className="min-h-screen flex flex-col bg-[#0B0B0F]">
      <Navbar />
      <main className="flex-1">
        <Suspense
          fallback={
            <div className="min-h-[60vh] flex items-center justify-center">
              <Loader />
            </div>
          }
        >
          <Routes>
            <Route path="/" element={<HomePage />} />
            <Route path="/login" element={<LoginPage />} />
            <Route path="/about" element={<AboutUs />} />
            <Route path="/contact" element={<Contact />} />
            <Route path="/book/:movieId" element={<BookingPage />} />
            <Route
              path="/my-bookings"
              element={
                <ProtectedRoute>
                  <MyBookings />
                </ProtectedRoute>
              }
            />

            {/* Admin Routes */}
            <Route
              path="/admin"
              element={
                <AdminRoute>
                  <DashboardLayout>
                    <AdminDashboard />
                  </DashboardLayout>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/movies"
              element={
                <AdminRoute>
                  <DashboardLayout>
                    <AdminMovies />
                  </DashboardLayout>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/booking"
              element={
                <AdminRoute>
                  <DashboardLayout>
                    <ShowAdmin />
                  </DashboardLayout>
                </AdminRoute>
              }
            />
            <Route
              path="/admin/show"
              element={
                <AdminRoute>
                  <DashboardLayout>
                    <Show />
                  </DashboardLayout>
                </AdminRoute>
              }
            />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </Suspense>

        <ToastContainer position="top-right" autoClose={3000} />
      </main>
      <Footer />
    </div>
  );
}

export default App;
