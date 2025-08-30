
import React, { useEffect, useMemo, useRef, useState } from "react";

/** Types */
// Recipe: { id, name, photo, ingredients: [{id,name,quantity,unit}], defaultServings }
const DAYS = ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"];
const DAY_FULL = { Mon:"Monday", Tue:"Tuesday", Wed:"Wednesday", Thu:"Thursday", Fri:"Friday", Sat:"Saturday", Sun:"Sunday" };

const STORAGE_KEYS = {
  recipes: "mp_recipes_v2",
  plan: "mp_plan_v2",
  days: "mp_days_v2",
  people: "mp_people_v2",
};

function uid(prefix="id"){ return `${prefix}_${Math.random().toString(36).slice(2)}_${Date.now()}`; }
function cls(...xs){ return xs.filter(Boolean).join(" "); }

/** Persisted state */
function useLocalStorageState(key, initialValue){
  const [state,setState] = useState(() => {
    try { const raw = localStorage.getItem(key); return raw ? JSON.parse(raw) : (typeof initialValue === "function" ? initialValue() : initialValue); }
    catch { return (typeof initialValue === "function" ? initialValue() : initialValue); }
  });
  useEffect(() => { try { localStorage.setItem(key, JSON.stringify(state)); } catch {} }, [key,state]);
  return [state,setState];
}

/** Aggregate shopping list across selected days; recipe ingredient quantities are per 2 people */
function aggregateShoppingList(recipes, plan, selectedDaysSet, people){
  const per2 = 2;
  const scale = (people || per2)/per2;
  const map = {};
  const entries = DAYS.filter(d => selectedDaysSet.has(d)).map(d => plan[d]).filter(Boolean);
  for(const id of entries){
    const r = recipes.find(x => x.id === id);
    if(!r) continue;
    for(const ing of r.ingredients){
      const key = `${ing.name.trim().toLowerCase()}__${ing.unit||""}`;
      if(!map[key]) map[key] = { name: ing.name.trim(), unit: (ing.unit||"").trim(), quantity: 0 };
      map[key].quantity += Number(ing.quantity||0) * scale;
    }
  }
  const list = Object.values(map).map(i => ({...i, quantity: Math.round(i.quantity*100)/100}));
  list.sort((a,b) => a.name.localeCompare(b.name));
  return list;
}

/** Small UI primitives */
function Section({title, actions, children}){
  return (
    <section className="bg-white rounded-2xl shadow p-4 sm:p-6 mb-6">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg sm:text-xl font-semibold">{title}</h2>
        <div className="flex gap-2">{actions}</div>
      </div>
      {children}
    </section>
  );
}

function EmptyState({title, children}){
  return (
    <div className="text-center py-12 text-gray-600">
      <div className="text-xl font-medium mb-2">{title}</div>
      <div className="max-w-lg mx-auto">{children}</div>
    </div>
  );
}

function Modal({open,onClose,title,children}){
  if(!open) return null;
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center">
      <div className="absolute inset-0 bg-black/30" onClick={onClose} />
      <div className="relative bg-white rounded-2xl shadow-xl w-[92vw] max-w-2xl p-4 sm:p-6">
        <div className="flex items-center justify-between mb-4">
          <h3 className="text-lg font-semibold">{title}</h3>
          <button className="px-3 py-1 rounded-lg border border-gray-200 hover:bg-gray-50" onClick={onClose} aria-label="Close">✕</button>
        </div>
        {children}
      </div>
    </div>
  );
}

/** ------------ Add Recipe: Card-style editor ------------ */
function AddRecipeForm({ initial, onSave, onCancel }){
  const [recipe, setRecipe] = useState(initial || { id: uid("r"), name: "", photo: null, ingredients: [] , defaultServings: 2});
  const fileRef = useRef(null);
  const setField = (patch) => setRecipe(r => ({...r, ...patch}));

  const handlePhotoChange = (file) => {
    if(!file) return setField({photo:null});
    const reader = new FileReader();
    reader.onload = () => setField({photo: reader.result});
    reader.readAsDataURL(file);
  };

  const updateIngredient = (idx, patch) => {
    setRecipe(r => {
      const ingredients = [...r.ingredients];
      ingredients[idx] = {...ingredients[idx], ...patch};
      return {...r, ingredients};
    });
  };

  const addIngredient = () => setRecipe(r => ({...r, ingredients: [...r.ingredients, {id: uid("ing"), name:"", quantity:0, unit:""}]}));
  const removeIngredient = (idx) => setRecipe(r => ({...r, ingredients: r.ingredients.filter((_,i)=>i!==idx)}));

  const canSave = recipe.name.trim() && recipe.ingredients.some(i => i.name.trim());

  return (
    <div className="max-w-sm mx-auto border rounded-2xl p-4 flex flex-col items-center gap-4">
      {/* Name */}
      <input
        type="text"
        placeholder="Dish name"
        className="w-full text-center font-semibold text-lg border-b border-gray-300 focus:outline-none p-2"
        value={recipe.name}
        onChange={(e)=> setField({name: e.target.value})}
      />

      {/* Photo */}
      <div className="w-40 h-40 bg-gray-100 rounded-xl flex items-center justify-center overflow-hidden cursor-pointer" onClick={() => fileRef.current && fileRef.current.click()}>
        {recipe.photo ? <img src={recipe.photo} alt="Recipe" className="w-full h-full object-cover" /> : <span className="text-gray-500">Upload photo</span>}
      </div>
      <input ref={fileRef} type="file" accept="image/*" className="hidden" onChange={(e)=> handlePhotoChange(e.target.files?.[0])} />

      {/* Ingredients */}
      <div className="w-full">
        <h3 className="text-sm font-medium mb-2">Ingredients (amounts feed 2 people)</h3>
        <div className="flex flex-col gap-2">
          {recipe.ingredients.map((ing, idx) => (
            <div key={ing.id || idx} className="flex gap-2 items-center">
              <input type="text" placeholder="Name" value={ing.name} onChange={(e)=>updateIngredient(idx,{name:e.target.value})} className="flex-1 border rounded-lg px-2 py-1" />
              <input type="number" placeholder="Qty" value={ing.quantity} onChange={(e)=>updateIngredient(idx,{quantity: Number(e.target.value)})} className="w-20 border rounded-lg px-2 py-1" />
              <input type="text" placeholder="Unit" value={ing.unit||""} onChange={(e)=>updateIngredient(idx,{unit:e.target.value})} className="w-16 border rounded-lg px-2 py-1" />
              <button className="px-2 text-red-500" onClick={()=>removeIngredient(idx)}>✕</button>
            </div>
          ))}
        </div>
        <button onClick={addIngredient} className="mt-2 px-3 py-1 border rounded-lg text-sm">+ Add ingredient</button>
      </div>

      {/* Actions */}
      <div className="flex gap-2 mt-4">
        <button disabled={!canSave} onClick={()=> onSave({
          ...recipe,
          name: recipe.name.trim(),
          ingredients: recipe.ingredients.filter(i => i.name.trim()).map(i => ({...i, name: i.name.trim(), unit:(i.unit||'').trim(), quantity: Number(i.quantity)||0}))
        })} className={`px-4 py-2 rounded-xl ${canSave ? "bg-black text-white" : "bg-gray-200 text-gray-500 cursor-not-allowed"}`}>Save</button>
        {onCancel && <button onClick={onCancel} className="px-4 py-2 border rounded-xl bg-white">Cancel</button>}
      </div>
    </div>
  );
}

/** ------------ Meal Plan: 7 card layout ------------ */
function MealPlanPage({ recipes, plan, setPlan, selectedDays, setSelectedDays }){
  const [pickerOpen, setPickerOpen] = useState(false);
  const [pickerDay, setPickerDay] = useState(null);

  const selectedDaysSet = useMemo(() => selectedDays, [selectedDays]);

  const toggleDay = (day) => {
    setSelectedDays(prev => {
      const next = new Set(prev);
      if(next.has(day)) next.delete(day); else next.add(day);
      return next;
    });
  };

  const randomForDay = (day) => {
    if(recipes.length === 0) return;
    const r = recipes[Math.floor(Math.random()*recipes.length)];
    setPlan(p => ({...p, [day]: r.id}));
  };

  const openPicker = (day) => { setPickerDay(day); setPickerOpen(true); };
  const chooseRecipeForDay = (day, id) => { setPlan(p => ({...p, [day]: id})); setPickerOpen(false); };

  return (
    <>
      <Section title="Weekly plan">
        <div className="grid grid-cols-2 md:grid-cols-4 lg:grid-cols-7 gap-4">
          {DAYS.map(day => {
            const recipeId = plan[day];
            const r = recipes.find(x => x.id === recipeId);
            const included = selectedDaysSet.has(day);
            return (
              <div key={day} className="border rounded-2xl p-3 flex flex-col items-center">
                {/* Buttons */}
                <div className="flex flex-col gap-2 w-full mb-2">
                  <button className="px-2 py-1 border rounded-lg bg-gray-50 hover:bg-gray-100" onClick={()=>randomForDay(day)}>Randomize</button>
                  <button className="px-2 py-1 border rounded-lg bg-gray-50 hover:bg-gray-100" onClick={()=>openPicker(day)}>From library</button>
                </div>

                {/* Day + checkbox */}
                <div className="flex items-center gap-2 mb-2">
                  <span className="font-medium">{DAY_FULL[day]}</span>
                  <input type="checkbox" checked={included} onChange={()=>toggleDay(day)} />
                </div>

                {/* Image */}
                <div className="w-24 h-24 rounded-xl overflow-hidden bg-gray-100 mb-2">
                  {r?.photo ? <img src={r.photo} alt={r.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-xs text-gray-500">No image</div>}
                </div>

                {/* Name */}
                <div className="font-medium text-center mb-2">{r ? r.name : "Dish name"}</div>

                {/* Ingredients */}
                <div className="text-xs text-gray-600 text-center whitespace-pre-line min-h-[72px]">
                  {r ? r.ingredients.map(i => `${i.quantity} ${i.unit||""} ${i.name}`).join("\n") : "Ingredients"}
                </div>
              </div>
            );
          })}
        </div>
      </Section>

      {/* Picker */}
      <Modal open={pickerOpen} onClose={()=>setPickerOpen(false)} title={`Pick a recipe for ${pickerDay ? DAY_FULL[pickerDay] : ""}`}>
        {recipes.length === 0 ? (
          <EmptyState title="No recipes yet">Add some recipes first, then come back to pick from your library.</EmptyState>
        ) : (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {recipes.map(r => (
              <button key={r.id} className="text-left rounded-2xl border border-gray-200 hover:border-black overflow-hidden" onClick={()=>chooseRecipeForDay(pickerDay, r.id)}>
                <div className="aspect-video bg-gray-100">{r.photo ? <img src={r.photo} alt={r.name} className="w-full h-full object-cover" /> : <div className="w-full h-full flex items-center justify-center text-gray-500">No photo</div>}</div>
                <div className="p-3">
                  <div className="font-medium">{r.name}</div>
                  <div className="text-xs text-gray-600">{r.ingredients.length} ingredients</div>
                </div>
              </button>
            ))}
          </div>
        )}
      </Modal>
    </>
  );
}

/** ------------ Library: Grid of recipe cards ------------ */
function LibraryPage({ recipes, onEdit, onDelete }){
  return (
    <Section title="Meal library" actions={<a href="#add" onClick={(e)=>e.preventDefault()} className="hidden" /> }>
      {recipes.length === 0 ? (
        <EmptyState title="No meals yet">Add your favorite recipes to build your library.</EmptyState>
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-6">
          {recipes.map(r => (
            <div key={r.id} className="border rounded-2xl p-4 flex flex-col items-center">
              <button onClick={()=>onEdit(r.id)} className="mb-2 px-3 py-1 border rounded-lg bg-gray-50 hover:bg-gray-100">Edit meal</button>
              <div className="w-28 h-28 rounded-xl overflow-hidden bg-gray-100 mb-2">
                {r.photo ? <img src={r.photo} alt={r.name} className="w-full h-full object-cover" /> : <div className="flex items-center justify-center h-full text-xs text-gray-500">No image</div>}
              </div>
              <div className="font-medium text-center mb-2">{r.name}</div>
              <div className="text-xs text-gray-600 text-center whitespace-pre-line">{r.ingredients.map(i => `${i.quantity} ${i.unit||""} ${i.name}`).join("\n")}</div>
              <button onClick={()=> window.confirm("Delete this recipe?") && onDelete(r.id)} className="mt-3 text-red-500 text-sm">Delete</button>
            </div>
          ))}
        </div>
      )}
    </Section>
  );
}

/** ------------ Shopping List (unchanged behavior) ------------ */
function ShoppingListPage({ recipes, plan, selectedDays, people, setPeople }){
  const list = useMemo(()=> aggregateShoppingList(recipes, plan, selectedDays, people), [recipes, plan, selectedDays, people]);
  return (
    <>
      <Section title="People to feed">
        <div className="max-w-xs">
          <label className="block">
            <span className="text-sm text-gray-700">People</span>
            <input type="number" min={1} value={people} onChange={(e)=> setPeople(Math.max(1, Number(e.target.value)||1))} className="mt-1 w-full rounded-xl border border-gray-300 px-3 py-2 focus:outline-none focus:ring-2 focus:ring-black" />
          </label>
          <div className="text-xs text-gray-600 mt-2">Amounts scale from the recipe default of <strong>2</strong> people.</div>
        </div>
      </Section>
      <Section title="Shopping list">
        {list.length === 0 ? (
          <EmptyState title="No items yet">Build a meal plan first, then come back for your shopping list.</EmptyState>
        ) : (
          <div className="overflow-x-auto">
            <table className="min-w-full border-separate border-spacing-y-2">
              <thead>
                <tr className="text-left text-sm text-gray-600">
                  <th className="px-2">Ingredient</th>
                  <th className="px-2 w-36">Total quantity</th>
                </tr>
              </thead>
              <tbody>
                {list.map(i => (
                  <tr key={`${i.name}__${i.unit||""}`} className="bg-gray-50">
                    <td className="px-2 py-2">{i.name}{i.unit ? <span className="text-xs text-gray-500">&nbsp;({i.unit})</span> : null}</td>
                    <td className="px-2 py-2">{i.quantity} {i.unit||""}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </Section>
    </>
  );
}

/** ------------ Main App ------------ */
export default function MealPlannerApp(){
  const [page, setPage] = useState("plan"); // "plan" | "shop" | "library" | "add"
  const [recipes, setRecipes] = useLocalStorageState(STORAGE_KEYS.recipes, []);
  const [plan, setPlan] = useLocalStorageState(STORAGE_KEYS.plan, {}); // { Mon: recipeId, ... }
  const [people, setPeople] = useLocalStorageState(STORAGE_KEYS.people, 2);
  const [selectedDaysArr, setSelectedDaysArr] = useLocalStorageState(STORAGE_KEYS.days, () => DAYS.slice(0,5));
  const selectedDays = useMemo(()=> new Set(Array.isArray(selectedDaysArr) ? selectedDaysArr : []), [selectedDaysArr]);
  const setSelectedDays = (updater) => {
    const next = updater(selectedDays);
    setSelectedDaysArr(Array.from(next));
  };

  // edit handling
  const [editingId, setEditingId] = useState(null);
  const editingRecipe = recipes.find(r => r.id === editingId) || null;

  const saveRecipe = (r) => {
    const clean = {
      ...r,
      name: r.name.trim(),
      defaultServings: 2,
      ingredients: r.ingredients.filter(i => i.name.trim()).map(i => ({...i, name:i.name.trim(), unit:(i.unit||"").trim(), quantity: Number(i.quantity)||0}))
    };
    setRecipes(prev => {
      const exists = prev.some(x => x.id === clean.id);
      return exists ? prev.map(x => x.id === clean.id ? clean : x) : [clean, ...prev];
    });
    setEditingId(null);
    setPage("library");
  };

  // Clean plan if recipe deleted
  useEffect(()=>{
    const ids = new Set(recipes.map(r => r.id));
    const next = {...plan};
    let changed=false;
    for(const d of DAYS){ if(next[d] && !ids.has(next[d])){ next[d] = null; changed=true; } }
    if(changed) setPlan(next);
  }, [recipes]); // eslint-disable-line

  return (
    <div className="min-h-screen bg-gradient-to-b from-gray-50 to-white">
      {/* Header */}
      <header className="sticky top-0 z-40 bg-white/80 backdrop-blur border-b border-gray-200">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between">
          <div className="text-lg sm:text-xl font-bold">🍽️ Meal Planner</div>
          <nav className="flex gap-2">
            <button className={cls("px-3 py-2 rounded-xl text-sm font-medium", page==="plan"?"bg-black text-white":"bg-white border border-gray-200")} onClick={()=>setPage("plan")}>Meal plan</button>
            <button className={cls("px-3 py-2 rounded-xl text-sm font-medium", page==="shop"?"bg-black text-white":"bg-white border border-gray-200")} onClick={()=>setPage("shop")}>Shopping list</button>
            <button className={cls("px-3 py-2 rounded-xl text-sm font-medium", page==="library"?"bg-black text-white":"bg-white border border-gray-200")} onClick={()=>setPage("library")}>Meal library</button>
            <button className={cls("px-3 py-2 rounded-xl text-sm font-medium", page==="add"?"bg-black text-white":"bg-white border border-gray-200")} onClick={()=>{ setEditingId(null); setPage("add"); }}>Add recipe</button>
          </nav>
        </div>
      </header>

      {/* Main */}
      <main className="max-w-6xl mx-auto px-4 py-6">
        {page==="add" && (
          <Section title={editingRecipe ? "Edit recipe" : "Add a new recipe"}>
            <AddRecipeForm initial={editingRecipe||undefined} onSave={saveRecipe} onCancel={()=> setPage("library")} />
          </Section>
        )}

        {page==="library" && (
          <LibraryPage
            recipes={recipes}
            onEdit={(id)=>{ setEditingId(id); setPage("add"); }}
            onDelete={(id)=> setRecipes(rs => rs.filter(x => x.id !== id))}
          />
        )}

        {page==="plan" && (
          <MealPlanPage
            recipes={recipes}
            plan={plan}
            setPlan={setPlan}
            selectedDays={selectedDays}
            setSelectedDays={setSelectedDays}
          />
        )}

        {page==="shop" && (
          <ShoppingListPage
            recipes={recipes}
            plan={plan}
            selectedDays={selectedDays}
            people={people}
            setPeople={setPeople}
          />
        )}

        <Section title="Tips">
          <ul className="list-disc pl-6 text-sm text-gray-700 space-y-1">
            <li>Ingredient amounts are defined per <strong>2</strong> people in your recipes. The shopping list scales them to your chosen number of people.</li>
            <li>Use the checkboxes to include/exclude weekdays in your plan.</li>
            <li>Everything is saved locally in your browser for now.</li>
          </ul>
        </Section>
      </main>

      {/* Footer */}
      <footer className="border-t border-gray-200 py-6 text-center text-xs text-gray-500">Built with ❤️ as an MVP.</footer>
    </div>
  );
}
