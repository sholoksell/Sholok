import { useEffect, useState } from 'react';
import { getDivisions, getDistricts, getAreas } from './locations';

// Same division order as the reference checkout.
const DIVISION_ORDER = ['Dhaka', 'Chattogram', 'Rajshahi', 'Khulna', 'Barishal', 'Sylhet', 'Rangpur', 'Mymensingh'];
const byDivision = (a, b) => (DIVISION_ORDER.indexOf(a) + 1 || 99) - (DIVISION_ORDER.indexOf(b) + 1 || 99);

// Division -> district -> area lists, loaded from the same tables Admin Shipping uses (cached).
export function useLocations(division, district) {
  const [state, setState] = useState({ divisions: null, districts: null, areas: null });
  useEffect(() => { let on = true; getDivisions().then((d) => on && setState((s) => ({ ...s, divisions: (d || []).slice().sort(byDivision) }))); return () => { on = false; }; }, []);
  useEffect(() => {
    let on = true;
    if (!division) { setState((s) => ({ ...s, districts: [] })); return undefined; }
    setState((s) => ({ ...s, districts: null }));
    getDistricts(division).then((d) => on && setState((s) => ({ ...s, districts: (d || []).slice().sort() })));
    return () => { on = false; };
  }, [division]);
  useEffect(() => {
    let on = true;
    if (!district) { setState((s) => ({ ...s, areas: [] })); return undefined; }
    setState((s) => ({ ...s, areas: null }));
    getAreas(district).then((d) => on && setState((s) => ({ ...s, areas: d || [] })));
    return () => { on = false; };
  }, [district]);
  return state;
}
