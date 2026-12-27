import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate, useLocation } from "react-router-dom";
import { lazy, Suspense, useEffect } from "react";
import { Provider } from "react-redux";
import { store } from "@/store/store";
import { LanguageProvider } from "@/contexts/LanguageContext";
import { ThemeProvider } from "@/components/ThemeProvider";
import ProtectedRoute from "@/components/ProtectedRoute";

// Eager load critical pages
import Index from "./pages/Index";
import Login from "./pages/Login";
import Register from "./pages/Register";
import NotFound from "./pages/NotFound";
import OrdersSignIn from "./pages/OrdersSignIn";
import About from "./pages/About";

// Shopping redirect — lives at shopping.sholok.com (base: '/'), strip /shopping prefix
const ShoppingRedirect = () => {
  const subPath = window.location.pathname.replace(/^\/shopping/, '') || '/';
  window.location.replace('https://shopping.sholok.com' + subPath + window.location.search + window.location.hash);
  return null;
};

// Blog redirect — lives at blog.sholok.com with base: '/blog/', preserve full pathname
const BlogRedirect = () => {
  window.location.replace('https://blog.sholok.com' + window.location.pathname + window.location.search + window.location.hash);
  return null;
};

// News redirect component - passes path through to news sub-app (nginx handles /news/* → news/index.html)
const NewsRedirect = () => {
  // Preserve the full path so article links like /news/article/slug work in the news sub-app
  window.location.replace(window.location.pathname + window.location.search + window.location.hash);
  return null;
};

// Old homepage URL: keep the query and hash (e.g. /home?mode=ai)
const HomeRedirect = () => {
  const { search, hash } = useLocation();
  return <Navigate to={{ pathname: "/", search, hash }} replace />;
};

// Smart Store redirect - opens the independent Smart Store sub-app
const SmartStoreRedirect = () => {
  useEffect(() => {
    window.location.replace('/smart-store/');
  }, []);
  return null;
};

// VideoPlatform redirect component - redirects to Video Platform sub-app at /VideoPlatform/
const TVRedirect = () => {
  useEffect(() => {
    // If the user pressed Back from within the VideoPlatform sub-app, go home instead of looping
    const ref = document.referrer;
    if (ref && ref.includes('/VideoPlatform')) {
      window.location.replace('/');
    } else {
      window.location.replace('/VideoPlatform/');
    }
  }, []);
  return null;
};

// Webtoon redirect component - redirects to Webtoon sub-app at /webtoon/
const WebtoonRedirect = () => {
  window.location.replace('/webtoon/');
  return null;
};

// Mail redirect component - redirects to Mail sub-app at /mail/
const MailRedirect = () => {
  window.location.replace('/mail/');
  return null;
};

// Series redirect component - redirects to Series sub-app at /series/
const SeriesRedirect = () => {
  window.location.replace('/series/');
  return null;
};

// Sports redirect component - redirects to Sports sub-app at /sports/
const SportsRedirect = () => {
  window.location.replace('/sports/');
  return null;
};

// Music redirect component - redirects to Music sub-app at /music/
const MusicRedirect = () => {
  window.location.replace('/music/');
  return null;
};

// Job Portal redirect component - redirects to Job Portal sub-app at /job-portal/
const JobPortalRedirect = () => {
  window.location.replace('/job-portal/');
  return null;
};

// Lazy load other pages for better performance
const SearchResults = lazy(() => import("./pages/SearchResults"));
const News = lazy(() => import("./pages/News"));
const QnA = lazy(() => import("./pages/QnA"));
const Blog = lazy(() => import("./pages/Blog"));
const Media = lazy(() => import("./pages/Media"));
const Profile = lazy(() => import("./pages/Profile"));
const AdminDashboard = lazy(() => import("./pages/admin/AdminDashboard"));
const Maps = lazy(() => import("./pages/Maps"));
const Translate = lazy(() => import("./pages/Translate"));
const Health = lazy(() => import("./pages/Health"));

// New pages
const Cafe = lazy(() => import("./pages/Cafe"));
const SmartStore = lazy(() => import("./pages/SmartStore"));
const Pay = lazy(() => import("./pages/Pay"));
// Music moved to sub-app at /music/
const Dictionary = lazy(() => import("./pages/Dictionary"));
const Finance = lazy(() => import("./pages/Finance"));
// Sports moved to sub-app at /sports/
// Music moved to sub-app at /music/
const Weather = lazy(() => import("./pages/Weather"));
const RealEstate = lazy(() => import("./pages/RealEstate"));
const Help = lazy(() => import("./pages/Help"));

const queryClient = new QueryClient();

// Loading fallback component
const PageLoader = () => (
  <div className="min-h-screen flex items-center justify-center">
    <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
  </div>
);

const App = () => (
  <Provider store={store}>
    <QueryClientProvider client={queryClient}>
      <ThemeProvider defaultTheme="light" storageKey="portal-ui-theme">
        <LanguageProvider>
          <TooltipProvider>
            <Toaster />
            <Sonner />
            <BrowserRouter>
              <Suspense fallback={<PageLoader />}>
                <Routes>
                <Route path="/" element={<Index />} />
                <Route path="/home" element={<HomeRedirect />} />
                <Route path="/search" element={<SearchResults />} />
                <Route path="/login" element={<Login />} />
                <Route path="/register" element={<Register />} />
                <Route path="/orders" element={<OrdersSignIn />} />
                <Route path="/about" element={<About />} />

                {/* Public Routes */}
                <Route path="/news" element={<NewsRedirect />} />
                <Route path="/news/*" element={<NewsRedirect />} />
                <Route path="/shopping" element={<ShoppingRedirect />} />
                <Route path="/shopping/*" element={<ShoppingRedirect />} />
                <Route path="/qna" element={<QnA />} />
                <Route path="/blog" element={<BlogRedirect />} />
                <Route path="/blog/*" element={<BlogRedirect />} />
                <Route path="/media" element={<Media />} />
                <Route path="/maps" element={<Maps />} />
                <Route path="/translate" element={<Translate />} />
                <Route path="/health" element={<Health />} />
                <Route path="/webtoon" element={<WebtoonRedirect />} />
                <Route path="/webtoon/*" element={<WebtoonRedirect />} />
                <Route path="/series" element={<SeriesRedirect />} />
                <Route path="/series/*" element={<SeriesRedirect />} />
                <Route path="/tv" element={<TVRedirect />} />
                <Route path="/tv/*" element={<TVRedirect />} />
                <Route path="/VideoPlatform" element={<TVRedirect />} />
                <Route path="/VideoPlatform/*" element={<TVRedirect />} />
                <Route path="/music" element={<MusicRedirect />} />
                <Route path="/music/*" element={<MusicRedirect />} />
                <Route path="/job-portal" element={<JobPortalRedirect />} />
                <Route path="/job-portal/*" element={<JobPortalRedirect />} />
                <Route path="/dictionary" element={<Dictionary />} />
                <Route path="/finance" element={<Finance />} />
                <Route path="/sports" element={<SportsRedirect />} />
                <Route path="/sports/*" element={<SportsRedirect />} />
                <Route path="/weather" element={<Weather />} />
                <Route path="/realestate" element={<RealEstate />} />

                {/* Protected Routes */}
                <Route path="/mail" element={<MailRedirect />} />
                <Route path="/mail/*" element={<MailRedirect />} />
                <Route path="/cafe" element={<Cafe />} />
                <Route path="/profile" element={<ProtectedRoute><Profile /></ProtectedRoute>} />
                <Route path="/smartstore" element={<SmartStoreRedirect />} />
                <Route path="/smartstore/*" element={<SmartStoreRedirect />} />
                <Route path="/pay" element={<ProtectedRoute><Pay /></ProtectedRoute>} />
                <Route path="/admin" element={<ProtectedRoute><AdminDashboard /></ProtectedRoute>} />

                <Route path="/help" element={<Help />} />
                <Route path="*" element={<NotFound />} />
              </Routes>
            </Suspense>
          </BrowserRouter>
        </TooltipProvider>
      </LanguageProvider>
    </ThemeProvider>
  </QueryClientProvider>
</Provider>
);

export default App;
