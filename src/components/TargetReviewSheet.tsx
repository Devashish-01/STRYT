import { useEffect, useState } from "react";
import ReviewSheet from "@/components/ReviewSheet";
import { businessService, providerService } from "@/services";

interface Props {
  targetType: "BUSINESS" | "PROVIDER";
  targetId: string;
  targetName: string;
  onSubmit: (rating: number, comment: string) => Promise<void>;
  onClose: () => void;
}

/**
 * The review sheet for a shop or provider reached from an order. Reviewing again updates the person's one review of
 * that seller, so the sheet opens on what they wrote before instead of blank (it waits for that read; a failed read
 * still opens it blank rather than blocking the review).
 */
export default function TargetReviewSheet({ targetType, targetId, targetName, onSubmit, onClose }: Props) {
  const [existing, setExisting] = useState<{ rating: number; comment: string } | null | undefined>(undefined);

  useEffect(() => {
    let live = true;
    const read = targetType === "PROVIDER" ? providerService.myReview(targetId) : businessService.myReview(targetId);
    read.then((r) => { if (live) setExisting(r); }).catch(() => { if (live) setExisting(null); });
    return () => { live = false; };
  }, [targetType, targetId]);

  if (existing === undefined) return null;
  return (
    <ReviewSheet
      targetName={targetName}
      initialRating={existing?.rating ?? 0}
      initialComment={existing?.comment ?? ""}
      onSubmit={onSubmit}
      onClose={onClose}
    />
  );
}
