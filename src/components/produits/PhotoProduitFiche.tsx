import React, { useRef, useState } from "react";
import { Camera, ImagePlus, Package } from "lucide-react";
import type { Database } from "../../lib/database.types";
import { adresseImageProduit, envoyerFichier, supprimerFichier } from "../../lib/stockageFichiers";
import { useConfirmation } from "../../hooks/useConfirmation";
import { Modal } from "../shared/Modal";
import { DetourerPhoto } from "./DetourerPhoto";

type ImageProduit = Database["public"]["Tables"]["product_images"]["Row"];
export function PhotoProduitFiche({
  nom,
  productId,
  storeId,
  images,
  modifiable,
  onAdd,
  onDelete,
}: {
  nom: string;
  productId: string;
  storeId: string | null;
  images: ImageProduit[];
  modifiable: boolean;
  onAdd?: (productId: string, chemin: string, ordre?: number) => Promise<{ error: string | null }>;
  onDelete?: (id: string) => Promise<{ error: string | null }>;
}) {
  const [ouverte, setOuverte] = useState(false);
  const [occupe, setOccupe] = useState(false);
  const verrou = useRef(false);
  const [erreur, setErreur] = useState<string | null>(null);
  const [detourage, setDetourage] = useState<{ image: ImageProduit; fichier: File } | null>(null);
  const remplacement = useRef<ImageProduit | null>(null);
  const fichier = useRef<HTMLInputElement>(null);
  const camera = useRef<HTMLInputElement>(null);
  const { confirmer, modaleConfirmation } = useConfirmation();
  const photos = [...images]
    .filter((i) => i.product_id === productId)
    .sort((a, b) => a.ordre - b.ordre);
  const peutAjouter = modifiable && !!storeId && !!onAdd;
  const peutRemplacer = peutAjouter && !!onDelete;

  const executer = async (action: () => Promise<void>) => {
    if (verrou.current) return;
    verrou.current = true;
    setOccupe(true);
    setErreur(null);
    try {
      await action();
    } catch (e) {
      setErreur(e instanceof Error ? e.message : "La photo n’a pas pu être enregistrée.");
    } finally {
      verrou.current = false;
      setOccupe(false);
    }
  };

  const enregistrer = async (photo: File, ancienne: ImageProduit | null) => {
    if (!peutAjouter || !storeId || !onAdd || (ancienne && !peutRemplacer)) return;
    const { chemin, error } = await envoyerFichier(
      "produits",
      storeId,
      `produits/${productId}`,
      photo,
    );
    if (error || !chemin) throw new Error(error ?? "Envoi impossible.");
    const ajout = await onAdd(
      productId,
      chemin,
      ancienne?.ordre ?? Math.max(-1, ...photos.map((p) => p.ordre)) + 1,
    );
    if (ajout.error) {
      await supprimerFichier("produits", chemin);
      throw new Error(ajout.error);
    }
    // The original is removed only after the new image has been attached successfully.
    if (ancienne && onDelete) {
      const retrait = await onDelete(ancienne.id);
      if (retrait.error)
        throw new Error(
          `La nouvelle photo a été ajoutée, mais l’ancienne est conservée : ${retrait.error}`,
        );
      await supprimerFichier("produits", ancienne.chemin);
    }
  };
  const choisir = (e: React.ChangeEvent<HTMLInputElement>) => {
    const photo = e.target.files?.[0];
    e.target.value = "";
    const ancienne = remplacement.current;
    remplacement.current = null;
    if (photo) void executer(() => enregistrer(photo, ancienne));
  };
  const retirer = (image: ImageProduit) =>
    executer(async () => {
      if (!modifiable || !onDelete) return;
      if (
        !(await confirmer(`Supprimer cette photo de « ${nom} » ?`, {
          danger: true,
          libelle: "Supprimer la photo",
        }))
      )
        return;
      const { error } = await onDelete(image.id);
      if (error) throw new Error(error);
      await supprimerFichier("produits", image.chemin);
    });
  const detourer = (image: ImageProduit) =>
    executer(async () => {
      const reponse = await fetch(adresseImageProduit(image.chemin));
      if (!reponse.ok) throw new Error("Impossible de charger cette photo.");
      const blob = await reponse.blob();
      setDetourage({ image, fichier: new File([blob], "photo", { type: blob.type }) });
    });
  return (
    <>
      <div className="detail-photo-produit">
        {photos[0] ? (
          <img src={adresseImageProduit(photos[0].chemin)} alt={nom} />
        ) : (
          <Package className="h-16 w-16 text-muted-foreground" aria-label="Aucune photo" />
        )}
        <div className="min-w-0">
          <p className="mb-2 text-xs text-muted-foreground">Photo du produit</p>
          {(peutAjouter || photos.length > 0) && (
            <button type="button" className="app-btn-secondary" onClick={() => setOuverte(true)}>
              <ImagePlus className="h-4 w-4" />
              {peutAjouter
                ? photos.length
                  ? "Changer la photo"
                  : "Importer une photo"
                : "Voir les photos"}
            </button>
          )}
        </div>
      </div>
      <Modal
        open={ouverte}
        onClose={() => setOuverte(false)}
        title="Photos du produit"
        description={nom}
        dismissible={!occupe}
        size="md"
      >
        <fieldset disabled={occupe}>
          <div className="space-y-4">
            {photos.map((image, i) => (
              <div key={image.id}>
                <img
                  src={adresseImageProduit(image.chemin)}
                  alt={`${nom} — photo ${i + 1}`}
                  className="mx-auto h-40 w-full object-contain"
                />
                {i === 0 && (
                  <p className="mt-1 text-center text-xs text-muted-foreground">Photo principale</p>
                )}
                <div className="detail-photo-actions">
                  {peutRemplacer && (
                    <>
                      <button
                        type="button"
                        className="app-btn-secondary"
                        onClick={() => {
                          remplacement.current = image;
                          fichier.current?.click();
                        }}
                      >
                        Remplacer
                      </button>
                      <button
                        type="button"
                        className="app-btn-secondary"
                        onClick={() => void detourer(image)}
                      >
                        Détourer
                      </button>
                    </>
                  )}
                  {modifiable && onDelete && (
                    <button
                      type="button"
                      className="app-btn-danger"
                      onClick={() => void retirer(image)}
                    >
                      Supprimer la photo
                    </button>
                  )}
                </div>
              </div>
            ))}
          </div>
          {peutAjouter && (
            <div className="detail-photo-actions">
              <button
                type="button"
                className="app-btn-secondary"
                onClick={() => {
                  remplacement.current = null;
                  fichier.current?.click();
                }}
              >
                <ImagePlus className="h-4 w-4" />
                Importer
              </button>
              <button
                type="button"
                className="app-btn-secondary"
                onClick={() => {
                  remplacement.current = null;
                  camera.current?.click();
                }}
              >
                <Camera className="h-4 w-4" />
                Prendre une photo
              </button>
              <input
                ref={fichier}
                type="file"
                accept="image/jpeg,image/png,image/webp,image/avif"
                hidden
                onChange={choisir}
              />
              <input
                ref={camera}
                type="file"
                accept="image/*"
                capture="environment"
                hidden
                onChange={choisir}
              />
            </div>
          )}
        </fieldset>
        {occupe && (
          <p role="status" className="text-sm text-muted-foreground">
            Traitement en cours…
          </p>
        )}
        {erreur && (
          <p role="alert" className="text-sm t-danger">
            {erreur}
          </p>
        )}
      </Modal>
      {detourage && (
        <DetourerPhoto
          open
          fichier={detourage.fichier}
          onClose={() => setDetourage(null)}
          onGarder={async (photo) => {
            await enregistrer(photo, detourage.image);
          }}
        />
      )}
      {modaleConfirmation}
    </>
  );
}
