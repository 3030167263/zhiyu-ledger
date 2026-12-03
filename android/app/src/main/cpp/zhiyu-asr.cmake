# The released arm64 library must run on baseline ARMv8-A CPUs, including
# Android's translation layer that does not implement every v8.2 atomic.
if(ANDROID AND CMAKE_ANDROID_ARCH_ABI STREQUAL "arm64-v8a")
  add_compile_options(-mno-outline-atomics)
  foreach(feature ARM82 ARM82DOT ARM82FP16FML ARM84BF16 ARM84I8MM ARM86SVE)
    set(NCNN_${feature} OFF CACHE BOOL "" FORCE)
  endforeach()
endif()
# Included in the pinned upstream project; register our JNI after its C API exists.
set(ZHIYU_JNI_FILE "${CMAKE_CURRENT_LIST_DIR}/zhiyu-asr.cpp")
function(zhiyu_add_asr)
  # Android provides pthread symbols in libc; ncnn's simple runtime adds a
  # desktop-only -lpthread that the NDK intentionally does not ship.
  if(ANDROID)
    get_target_property(zhiyu_ncnn_links ncnn INTERFACE_LINK_LIBRARIES)
    list(FILTER zhiyu_ncnn_links EXCLUDE REGEX "^pthread$")
    set_property(TARGET ncnn PROPERTY INTERFACE_LINK_LIBRARIES "${zhiyu_ncnn_links}")
  endif()
  add_library(zhiyu_asr SHARED "${ZHIYU_JNI_FILE}")
  target_include_directories(zhiyu_asr PRIVATE "${CMAKE_SOURCE_DIR}")
  target_link_libraries(zhiyu_asr PRIVATE sherpa-ncnn-c-api log)
  target_link_options(zhiyu_asr PRIVATE "-Wl,-z,max-page-size=16384")
endfunction()
cmake_language(DEFER CALL zhiyu_add_asr)
