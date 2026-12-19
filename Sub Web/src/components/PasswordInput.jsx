import React, { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

export const FIELD_CLS =
  'h-12 w-full rounded-xl border border-gray-200 bg-white px-4 text-sm font-medium text-gray-800 outline-none transition-all duration-200 placeholder:font-normal placeholder:text-gray-400 focus:border-sale focus:shadow-[0_0_0_3px_rgba(211,23,16,0.15)]';

// Password field with a show / hide toggle (used by the Login and Sign Up pages).
const PasswordInput = ({ className = '', ...props }) => {
  const [show, setShow] = useState(false);
  return (
    <div className="relative">
      <input {...props} type={show ? 'text' : 'password'} className={FIELD_CLS + ' pr-12 ' + className} />
      <button
        type="button"
        onClick={() => setShow((v) => !v)}
        aria-label={show ? 'Hide password' : 'Show password'}
        className="absolute right-2 top-1/2 grid h-8 w-8 -translate-y-1/2 place-items-center rounded-full text-gray-400 transition-colors hover:bg-sale-soft hover:text-sale"
      >
        {show ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
      </button>
    </div>
  );
};

export default PasswordInput;
