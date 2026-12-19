import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useAuth } from '@/contexts/AuthContext';
import { useLanguage } from '@/contexts/LanguageContext';
import { Button } from '@/components/ui/button';
import PasswordInput, { FIELD_CLS } from '@/components/PasswordInput';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { toast } from 'sonner';

const LoginPage = () => {
  const navigate = useNavigate();
  const { login } = useAuth();
  const { t, language } = useLanguage();
  const [isLoading, setIsLoading] = useState(false);
  const [formData, setFormData] = useState({
    email: '',
    password: '',
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    setIsLoading(true);

    const result = await login(formData.email, formData.password);

    if (result.success) {
      toast.success(t('loginSuccess'));
      navigate('/');
    } else {
      toast.error(result.message);
    }

    setIsLoading(false);
  };

  const handleChange = (e) => {
    setFormData({
      ...formData,
      [e.target.name]: e.target.value,
    });
  };

  return (
    <div className="container mx-auto px-4 py-12">
      <div className="max-w-md mx-auto">
        <Card className="rounded-3xl border-gray-100 shadow-[0_30px_60px_-30px_rgba(93,0,150,0.35)]">
          <CardHeader>
            <CardTitle className="font-display text-2xl font-extrabold">{t('welcomeBack')}</CardTitle>
            <CardDescription>{t('loginToContinue')}</CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit} className="space-y-4">
              <div>
                <label className="mb-1.5 block text-sm font-semibold text-gray-700">{t('email')}</label>
                <input
                  type="email"
                  name="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  required
                  className={FIELD_CLS}
                />
              </div>

              <div>
                <label className="mb-1.5 block text-sm font-semibold text-gray-700">{t('password')}</label>
                <PasswordInput
                  name="password"
                  autoComplete="current-password"
                  value={formData.password}
                  onChange={handleChange}
                  required
                />
              </div>

              <div className="flex items-center justify-between text-sm">
                <label className="flex items-center gap-2">
                  <input type="checkbox" className="rounded" />
                  {t('rememberMe')}
                </label>
                <Link to="/forgot-password" className="font-semibold text-primary transition-colors hover:text-sale hover:underline">
                  {t('forgotPassword')}
                </Link>
              </div>

              <Button type="submit" className="h-12 w-full rounded-full bg-primary text-sm font-bold text-white shadow-sm transition-colors duration-200 hover:bg-sale" disabled={isLoading}>
                {isLoading ? t('loggingIn') : t('login')}
              </Button>
            </form>

            <div className="mt-6 text-center text-sm">
              {t('noAccount')}{' '}
              <Link to="/register" className="font-bold text-primary transition-colors hover:text-sale hover:underline">
                {language === 'bn' ? t('register') : 'Sign up'}
              </Link>
            </div>

            <div className="mt-4 pt-4 border-t text-center text-sm text-gray-500">
              {t('areYouVendor')}{' '}
              <Link to="/vendor/login" className="text-green-600 font-medium hover:underline">
                {t('signInVendorPanel')}
              </Link>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
};

export default LoginPage;
