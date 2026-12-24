"use client";

import { useContext, useEffect } from "react";
import { PageTitleContext } from "../layout";
import { PayrollExtended } from "@/components/payroll-extended/payroll-extended";

export default function PayrollExtendedPage() {
  const { setTitle } = useContext(PageTitleContext);

  useEffect(() => {
    setTitle("Payroll Extended");
  }, [setTitle]);

  return <PayrollExtended />;
}
