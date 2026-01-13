export const CampaignBand = () => {
  return (
    <section className="w-full">
      <div className="flex py-4 bg-primary">
        {[1, 2, 3, 4, 5, 6, 7, 8, 9, 10].map((v) => (
          <div
            key={v}
            className="text-4xl font-semibold whitespace-nowrap uppercase text-white"
          >
            Support the Tool You Love
            <span className="p-4">•</span>
          </div>
        ))}
      </div>
    </section>
  );
};
