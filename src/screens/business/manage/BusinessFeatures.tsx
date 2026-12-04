import { useParams } from "react-router-dom";
import SellerFeatureSettings from "@/components/console/SellerFeatureSettings";
import ManageNav from "./ManageNav";

export default function BusinessFeatures() {
  const { id = "" } = useParams();
  return <SellerFeatureSettings kind="business" navigation={<ManageNav bizId={id} />} />;
}
