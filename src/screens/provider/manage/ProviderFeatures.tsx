import { useParams } from "react-router-dom";
import SellerFeatureSettings from "@/components/console/SellerFeatureSettings";
import ProviderManageNav from "./ProviderManageNav";

export default function ProviderFeatures() {
  const { id = "" } = useParams();
  return <SellerFeatureSettings kind="provider" navigation={<ProviderManageNav pid={id} />} />;
}
