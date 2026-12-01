import { useCallback, useEffect, useMemo, useState } from 'react';
// @ts-expect-error Existing JSX calendar component.
import CalendarApp from './App.jsx';
import MealPlanner from '../kitchen/app/meal-planner';
import { useKitchen } from '../kitchen/lib/use-kitchen';
import { mealEvents, type MealTarget } from '../kitchen/lib/calendar-meals';
import type { HouseholdUser } from '../kitchen/lib/household';
export default function HomeWorkspace({user,onSignOut}:{user:HouseholdUser;onSignOut:()=>void}) {
  const kitchen=useKitchen(user.id);
  useEffect(()=>{if('serviceWorker' in navigator)void navigator.serviceWorker.register('/sw.js').catch(()=>{});},[]);
  const events=useMemo(()=>mealEvents(kitchen.cells),[kitchen.cells]);
  const [recipe,setRecipe]=useState<{id:string;target?:MealTarget}>();
  const clearRecipe=useCallback(()=>setRecipe(undefined),[]);
  const openMeal=useCallback((id:string,target?:MealTarget)=>setRecipe({id,target}),[]);
  const removeMeal=useCallback((slotKey:string)=>{kitchen.change({[slotKey]:null});},[kitchen.change]);
  const signOut=()=>{if(kitchen.status!=='All changes synced'){alert('Sync your meal changes before signing out.');return;}onSignOut();};
  return <CalendarApp mealEvents={events} onSignOut={signOut} openMeal={openMeal} removeMeal={removeMeal} mealRecipe={recipe}
    kitchenPanel={({page,onNavigate,homeDay}:{page:Parameters<typeof MealPlanner>[0]['activeTab'];onNavigate:Parameters<typeof MealPlanner>[0]['onNavigate'];homeDay:string})=>
      <div className="kitchen-workspace"><MealPlanner user={user} onSignOut={signOut} kitchen={kitchen} activeTab={page} onNavigate={onNavigate} openRecipe={recipe} onRecipeOpened={clearRecipe} homeDay={homeDay}/></div>}/>;
}
