import { Suspense } from "react";
import StoresManager from "./StoresManager";

export default function AccountsPage() {
  return (
    <Suspense fallback={null}>
      <StoresManager />
    </Suspense>
  );
}
