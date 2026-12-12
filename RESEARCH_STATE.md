# Validated retrieval extension

All500goldqueries/all4220sourceabstracts, noGTanswerfeatures. PrimaryentityBM25 Hit@5 .986(493/500),paircoverage .982(491/500);gain−.004,pairedclusterbootstrap95%[-.01,0],0fixes2regressions498ties. CandidateHit@1 .920 versus .916; does not replace negative primary. FulltemplateHit@5 .972. This is assigned-source recovery in a closed curated corpus,not complete relevance or biomedicalfactuality.

Regressions:Set70 IGHV3-53>S rank1→480;Set137 SE>CBP20 rank2→8. Both assignedabstracts havezero canonicalproteinmatches underregisteredwhole-tokenrule; no claim that absence is an error or that lexicalmatch impliessupport. No tuning/rerun torescueknownlosses. Alias/shortsymbolhandling is untestedfuturework.

Independentchecker rebuilt4,220,000BM25scores,2,110,000coveragevalues,1500fullranks/top10lists andpairedclusterbootstrap. Fullfreshrecords,summary,and15MBscore-vectorarchive byte-identical. Sciencefilessealed. No nativepaidLLM/evaluator/embeddingpipeline,clinicalresult or completepaperreproductionclaim. Sourcecount4220versus4420paperpresentation discrepancyretained. All500 unorderedproteinpairclustersdistinct.
