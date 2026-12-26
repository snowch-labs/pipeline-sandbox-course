#include <stdio.h>

void bar(int km) {
    for (int i = 0; i < km; i++) {
        printf("*");
    }
    printf("\n");
}

int larger(int a, int b) {
    if (a > b) {
        return a;
    }
    return b;
}

int main(void) {
    int one = 0;
    int two = 0;
    int three = 0;
    printf("Day 1? ");
    scanf("%d", &one);
    printf("Day 2? ");
    scanf("%d", &two);
    printf("Day 3? ");
    scanf("%d", &three);
    bar(one);
    bar(two);
    bar(three);
    int most = larger(one, two);
    most = larger(most, three);
    printf("Longest: %d\n", most);
    return 0;
}
