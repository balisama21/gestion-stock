import React from "react";
import { createRoot } from "react-dom/client";
import { FilActivite, type ActiviteAffichee } from "../features/dashboard-v2/accueil/FilActivite";
import "../styles.css";
import "../features/dashboard-v2/accueil/accueil.css";
const lignes: ActiviteAffichee[] = Array.from({length:9},(_,i)=>({id:i,jour:"2026-12-"+String(20-i).padStart(2,"0"),heure:"15:01",texte:i===0?"Devis · DEV002":"Vente · V00"+i,montant:i===0?0:6500,famille:"vente",action:"creation",acteur:"Vous"}));
if(new URLSearchParams(location.search).has("sombre")) document.documentElement.classList.add("dark");
createRoot(document.getElementById("root")!).render(<main className="acc-page" style={{padding:16,maxWidth:650,margin:"auto"}}><FilActivite activites={lignes} montantsVisibles onToutVoir={()=>{}}/><div style={{height:1200}} aria-hidden="true"/></main>);
