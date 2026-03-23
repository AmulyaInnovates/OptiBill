import React, { useState } from "react";
import { Link } from "react-router-dom";

const BrandLogo = () => {
  const [logoMissing, setLogoMissing] = useState(false);

  return (
    <Link
      to="/dashboard"
      className="flex items-center gap-2 font-extrabold text-base tracking-tight"
      style={{ color: "var(--accent)" }}
      aria-label="OptiBill home"
    >
      {!logoMissing && (
        <img
          src="/logo.png"
          alt="OptiBill"
          className="h-9 w-auto object-contain"
          onError={() => setLogoMissing(true)}
        />
      )}

      {logoMissing && (
        <>
          <span
            className="w-8 h-8 rounded-lg flex items-center justify-center text-white text-xs font-black"
            style={{ background: "var(--accent)" }}
          >
            OB
          </span>
          <span>OptiBill</span>
        </>
      )}
    </Link>
  );
};

export default BrandLogo;
