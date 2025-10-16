import {
  GeneralView,
  GeneralViewHeader,
} from "@/components/refine-ui/views/general-view";

export default function DashboardPage() {
  return (
    <GeneralView>
      <GeneralViewHeader
        title="Dashboard"
        enableBackButton={false}
        headerClassName="px-11"
      />
      <div>this is Dashboard</div>
    </GeneralView>
  );
}
