# AMBA Radar & Safety — Security Specification (Phase 0 TDD)

## 1. Data Invariants
- Solo dos cuentas autenticadas **con email verificado** (`<OWNER_EMAIL>` titular y `<BACKUP_EMAIL>` respaldo de confianza) pueden leer o escribir en el vault privado `/vaults/primary/...`.
- Ningún otro usuario autenticado o anónimo puede leer, listar ni escribir ningún documento (`default-deny` en `{document=**}`).
- Todo documento del vault debe incluir `ownerId == 'primary'`, `createdAt == request.time` en creación y `updatedAt == request.time` en creación y actualización.
- `ownerId` y `createdAt` son inmutables después de crearse.
- Las rutas legadas `/users/{userId}/...` quedan en **solo lectura** exclusivamente para `<OWNER_EMAIL>` (email verificado + `request.auth.uid == userId`) para permitir migración sin pérdida de datos.
- Todos los IDs de ruta (`vaultId`, `userId`, `jobId`, `lineId`) cumplen `^[a-zA-Z0-9_\-]+$` y longitud `<= 128`.
- Todas las listas acotadas (`quickTags`) tienen `size() <= 12` y validación de tipo del primer elemento cuando no están vacías.
- Todo gasto en `/vaults/primary/expenses/{expenseId}` valida `ownerId == 'primary'`, `type in ['fixed', 'variable']`, `category` dentro del enum permitido, `month` con formato `YYYY-MM`, `amount` entre `0` y `100.000.000`, `dueDay` opcional entre `1` y `31`, y `title`/`notes` con límite de longitud.
- La ficha de seguridad (`safety`) nunca almacena contraseñas, PINs ni tokens; todos los strings tienen límites estrictos de longitud.

## 2. The "Dirty Dozen" Attack Payloads
1. **Unauthenticated Read**: `GET /vaults/primary/private/settings` sin `request.auth` → `PERMISSION_DENIED`.
2. **Third Verified User Read**: `GET /vaults/primary/jobs/job-1` con `email: "otro@gmail.com"` → `PERMISSION_DENIED`.
3. **Unverified Primary Email Spoof**: `GET /vaults/primary/private/settings` con `email: "<OWNER_EMAIL>", email_verified: false` → `PERMISSION_DENIED`.
4. **Unverified Backup Email Spoof**: `GET /vaults/primary/private/settings` con `email: "<BACKUP_EMAIL>", email_verified: false` → `PERMISSION_DENIED`.
5. **Wrong Vault Path Injection**: Cuenta autorizada intentando `SET /vaults/otroVault/jobs/job-1` → `PERMISSION_DENIED`.
6. **Backup Account Reading Legacy UID Path**: `<BACKUP_EMAIL>` intentando `GET /users/{ownerUid}/private/settings` → `PERMISSION_DENIED`.
7. **OwnerId Spoofing on Create**: `{ ownerId: "otroOwner", ... }` en `/vaults/primary/...` → `PERMISSION_DENIED`.
8. **Shadow Field Injection on Create / Update**: `{ ..., isAdmin: true }` → `PERMISSION_DENIED` por `keys().hasOnly(...)` / `affectedKeys().hasOnly(...)`.
9. **Immutable Field Mutation**: Update intentando cambiar `createdAt` o `ownerId` → `PERMISSION_DENIED`.
10. **Client Timestamp Forgery**: Create con `createdAt: "2020-01-01T00:00:00Z"` en vez de `request.time` → `PERMISSION_DENIED`.
11. **ID Poisoning**: Create en `/vaults/primary/jobs/bad$id!...` o ID > 128 chars → `PERMISSION_DENIED`.
12. **Oversized String / Unbounded Array**: `notes` > 2.000 chars, `company` > 160 chars, `quickTags` > 12 items o `[123]` → `PERMISSION_DENIED`.

## 3. Red Team Verification Checklist
- Every collection in `firebase-blueprint.json` has an explicit `match` block.
- `match /{document=**} { allow read, write: if false; }` is the first rule inside `match /databases/{database}/documents`.
- Every `allow list` explicitly evaluates `resource.data.ownerId == 'primary'` (or `request.auth.uid` on legacy read-only routes).
- Every `allow update` begins with `isValid[Entity](incoming(), 'primary')`.
- Every string has a `.size()` limit.
