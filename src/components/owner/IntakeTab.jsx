import IntakeForm from "../shared/IntakeForm";

export default function IntakeTab(props) {
  return (
    <section className="rounded-xl bg-slate-800 border border-slate-700 p-3">
      <IntakeForm {...props} showTable />
    </section>
  );
}