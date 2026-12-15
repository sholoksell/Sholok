import { useState } from 'react';
import { Compass, Plus, Edit, Trash2, Search, Eye, EyeOff } from 'lucide-react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';

interface DiscoverItem {
  id: string;
  title: string;
  subtitle: string;
  image: string;
  link: string;
  sortOrder: number;
  enabled: boolean;
}

const MOCK: DiscoverItem[] = [
  { id: '1', title: 'New Arrivals', subtitle: 'Fresh products every day', image: '/placeholder.jpg', link: '/new-arrivals', sortOrder: 1, enabled: true },
  { id: '2', title: 'Trending Now', subtitle: 'What shoppers love', image: '/placeholder.jpg', link: '/trending', sortOrder: 2, enabled: true },
  { id: '3', title: 'Staff Picks', subtitle: 'Curated by our team', image: '/placeholder.jpg', link: '/staff-picks', sortOrder: 3, enabled: false },
];

export default function Discover() {
  const [search, setSearch] = useState('');
  const items = MOCK.filter(i => !search || i.title.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between">
        <div className="flex items-center gap-3">
          <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-500 to-cyan-600 flex items-center justify-center shadow-lg">
            <Compass className="w-5 h-5 text-white" />
          </div>
          <div>
            <h1 className="text-2xl font-bold text-foreground">Discover</h1>
            <p className="text-sm text-muted-foreground">Manage Discover section cards &amp; banners</p>
          </div>
        </div>
        <Button className="gap-2 bg-gradient-to-r from-blue-500 to-cyan-600 hover:from-blue-600 hover:to-cyan-700 text-white border-0 shadow-lg">
          <Plus className="w-4 h-4" />
          Add Card
        </Button>
      </div>

      <div className="grid grid-cols-2 md:grid-cols-3 gap-4">
        {[{ label: 'Total Cards', value: MOCK.length }, { label: 'Active', value: MOCK.filter(i => i.enabled).length }, { label: 'Hidden', value: MOCK.filter(i => !i.enabled).length }].map(k => (
          <Card key={k.label} className="bg-card/80 backdrop-blur-sm border-0 shadow-md">
            <CardContent className="p-4">
              <p className="text-xs text-muted-foreground uppercase tracking-wide mb-1">{k.label}</p>
              <p className="text-3xl font-bold text-foreground">{k.value}</p>
            </CardContent>
          </Card>
        ))}
      </div>

      <Card className="bg-card/80 backdrop-blur-sm shadow-sm">
        <CardHeader className="pb-3 flex-row items-center justify-between space-y-0">
          <CardTitle className="text-base">Cards</CardTitle>
          <div className="relative w-56">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-muted-foreground" />
            <Input placeholder="Search…" value={search} onChange={e => setSearch(e.target.value)} className="pl-8 h-8 text-sm" />
          </div>
        </CardHeader>
        <CardContent className="p-0">
          <table className="w-full text-sm">
            <thead><tr className="border-b bg-muted/40"><th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Title</th><th className="text-left px-4 py-2.5 text-xs font-semibold text-muted-foreground">Link</th><th className="text-center px-4 py-2.5 text-xs font-semibold text-muted-foreground">Order</th><th className="text-center px-4 py-2.5 text-xs font-semibold text-muted-foreground">Status</th><th className="text-right px-4 py-2.5 text-xs font-semibold text-muted-foreground">Actions</th></tr></thead>
            <tbody>
              {items.map(item => (
                <tr key={item.id} className="border-b last:border-0 hover:bg-muted/30 transition-colors group">
                  <td className="px-4 py-3"><p className="font-medium text-foreground">{item.title}</p><p className="text-xs text-muted-foreground">{item.subtitle}</p></td>
                  <td className="px-4 py-3 text-muted-foreground font-mono text-xs">{item.link}</td>
                  <td className="px-4 py-3 text-center"><span className="inline-flex items-center justify-center w-7 h-7 rounded-lg bg-muted text-xs font-semibold">{item.sortOrder}</span></td>
                  <td className="px-4 py-3 text-center">
                    <Badge variant={item.enabled ? 'default' : 'secondary'} className={item.enabled ? 'bg-green-500/15 text-green-600 border-green-500/30' : ''}>{item.enabled ? 'Active' : 'Hidden'}</Badge>
                  </td>
                  <td className="px-4 py-3"><div className="flex items-center justify-end gap-1 opacity-60 group-hover:opacity-100 transition-opacity">
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0">{item.enabled ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}</Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0"><Edit className="w-3.5 h-3.5" /></Button>
                    <Button size="sm" variant="ghost" className="h-7 w-7 p-0 hover:text-destructive"><Trash2 className="w-3.5 h-3.5" /></Button>
                  </div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </CardContent>
      </Card>
    </div>
  );
}
