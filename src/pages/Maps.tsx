import { Link } from "react-router-dom";
import { Home } from "lucide-react";
import Header from "@/components/portal/Header";

const Maps = () => {
  const src =
    "https://maps.google.com/maps?q=Dhaka,Bangladesh&z=12&output=embed";

  return (
    <div className="min-h-screen bg-background flex flex-col">
      <Header />

      {/* Thin breadcrumb bar */}
      <div className="flex items-center gap-2 px-4 py-2 border-b border-border bg-card text-sm text-muted-foreground">
        <Link to="/home" className="flex items-center gap-1 hover:text-primary transition-colors">
          <Home className="w-3.5 h-3.5" />
          Home
        </Link>
        <span>/</span>
        <span className="text-foreground font-medium">Maps</span>
      </div>

      {/* Full-height Google Maps iframe */}
      <div className="flex-1 w-full" style={{ minHeight: 0 }}>
        <iframe
          src={src}
          title="Google Maps — Dhaka, Bangladesh"
          width="100%"
          height="100%"
          style={{ border: 0, display: "block", minHeight: "calc(100vh - 110px)" }}
          allowFullScreen
          loading="eager"
          referrerPolicy="no-referrer-when-downgrade"
        />
      </div>
    </div>
  );
};

export default Maps;
